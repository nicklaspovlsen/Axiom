'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { runAgent, type Agent } from '@/lib/agents';
import { str, toNum } from '@/lib/format';

export async function saveAgent(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const row = {
    name: str(fd.get('name')) ?? 'Markedsagent',
    region_codes: fd.getAll('areas').map(String), categories: fd.getAll('cats').map(String),
    instruction: str(fd.get('instruction')), use_ai: fd.get('use_ai') === 'on',
    interval_days: Math.max(1, Math.round(toNum(fd.get('interval_days')) ?? 7)),
    publish_mode: fd.get('publish_mode') === 'auto' ? 'auto' : 'draft', enabled: fd.get('enabled') === 'on',
  };
  const { error } = id ? await sb.from('ai_agents').update(row).eq('id', id) : await sb.from('ai_agents').insert(row);
  if (error) redirect(`/admin/agenter?err=${encodeURIComponent(error.message)}`);
  await logAudit(s.userId, 'agent.save', 'ai_agents', id ?? undefined, row).catch(() => {});
  revalidatePath('/admin/agenter');
  redirect('/admin/agenter?ok=Gemt');
}

export async function runNow(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const { data: a } = await sb.from('ai_agents').select('*').eq('id', id ?? '').maybeSingle();
  if (!a) redirect('/admin/agenter?err=Agenten+blev+ikke+fundet');
  const r = await runAgent(sb, a as Agent);
  await logAudit(s.userId, 'agent.run', 'ai_agents', a.id, r).catch(() => {});
  revalidatePath('/admin/agenter');
  redirect(`/admin/agenter?${r.status === 'error' ? 'err' : 'ok'}=${encodeURIComponent(r.message)}`);
}

export async function deleteAgent(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (id) { await sb.from('ai_agents').delete().eq('id', id); await logAudit(s.userId, 'agent.delete', 'ai_agents', id).catch(() => {}); }
  revalidatePath('/admin/agenter');
  redirect('/admin/agenter?ok=Slettet');
}

export async function setReportStatus(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id')); const publish = fd.get('publish') === '1';
  if (id) await sb.from('market_reports').update({ status: publish ? 'published' : 'draft', published_at: publish ? new Date().toISOString() : null }).eq('id', id);
  await logAudit(s.userId, publish ? 'report.publish' : 'report.unpublish', 'market_reports', id ?? undefined).catch(() => {});
  revalidatePath('/admin/agenter');
  redirect('/admin/agenter?ok=Opdateret');
}
