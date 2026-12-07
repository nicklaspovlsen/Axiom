'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { aiAvailable, aiAnalyzeFile, AI_SYSTEM_BASE } from '@/lib/ai';
import { getSetting } from '@/lib/settings';
import { primaryProperty } from '@/lib/referrals';
import { str } from '@/lib/format';

const CATS = ['koebsaftale', 'skoede', 'laan', 'forsikring', 'energimaerke', 'ejerforening', 'renovering', 'garanti', 'vurdering', 'salg', 'andet'];
const MIME_OK = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export async function uploadDocument(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const file = fd.get('file');
  const category = str(fd.get('category')) ?? 'andet';
  if (!(file instanceof File) || file.size === 0) redirect('/app/dokumenter?fejl=fil');
  if (file.size > 10 * 1024 * 1024) redirect('/app/dokumenter?fejl=stoerrelse');
  if (!MIME_OK.includes(file.type) || !CATS.includes(category)) redirect('/app/dokumenter?fejl=type');
  const path = `${s.memberId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]/g, '_')}`;
  const { error } = await sb.storage.from('documents').upload(path, file, { contentType: file.type });
  if (error) redirect('/app/dokumenter?fejl=upload');
  const prop = await primaryProperty(sb, s.memberId);
  await sb.from('documents').insert({
    member_id: s.memberId, property_id: prop?.id ?? null, category, title: str(fd.get('title')) ?? file.name,
    storage_path: path, mime_type: file.type, size_bytes: file.size, ai_analysis_allowed: fd.get('ai') === 'on',
  });
  revalidatePath('/app/dokumenter');
  redirect('/app/dokumenter?gemt=1');
}

export async function deleteDocument(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return;
  const { data: d } = await sb.from('documents').select('storage_path').eq('id', id).eq('member_id', s.memberId).maybeSingle();
  if (!d) return;
  await sb.storage.from('documents').remove([d.storage_path]);
  await sb.from('documents').delete().eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app/dokumenter');
}

export async function toggleAi(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return;
  await sb.from('documents').update({ ai_analysis_allowed: fd.get('allow') === '1' }).eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app/dokumenter');
}

export async function analyzeDocument(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return;
  const { data: d } = await sb.from('documents').select('*').eq('id', id).eq('member_id', s.memberId).maybeSingle();
  if (!d) return;
  const { data: consent } = await sb.from('consents').select('granted, revoked_at').eq('member_id', s.memberId).eq('kind', 'ai_processing').order('granted_at', { ascending: false }).limit(1).maybeSingle();
  if (!d.ai_analysis_allowed || !consent?.granted || consent.revoked_at || !aiAvailable() || !(await getSetting<boolean>('ai.enabled', true))) {
    redirect('/app/dokumenter?fejl=ai');
  }
  await sb.from('documents').update({ analysis_status: 'pending' }).eq('id', id);
  try {
    const { data: blob, error } = await sb.storage.from('documents').download(d.storage_path);
    if (error || !blob) throw new Error('Filen kunne ikke hentes');
    const text = await aiAnalyzeFile(
      AI_SYSTEM_BASE,
      'Lav et kort, struktureret resumé på dansk af dokumentet: hvad det er, de vigtigste vilkår, beløb, datoer og frister, og ting medlemmet bør være opmærksom på. Skriv kun det, der står i dokumentet. Hvis noget er uklart, så sig det. Angiv ikke råd, der kræver autoriseret rådgivning.',
      { mime: d.mime_type ?? 'application/octet-stream', data: Buffer.from(await blob.arrayBuffer()) },
    );
    await sb.from('documents').update({ analysis_status: 'done', analysis_summary: text }).eq('id', id);
  } catch {
    await sb.from('documents').update({ analysis_status: 'failed' }).eq('id', id);
  }
  revalidatePath('/app/dokumenter');
}
