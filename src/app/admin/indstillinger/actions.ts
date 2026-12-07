'use server';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseService } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/indstillinger';
const DOCS = ['terms', 'privacy', 'cookies', 'sales_terms', 'partners', 'automated_estimates'];
const ROLES = ['member', 'advisor', 'admin'];

async function upsertSetting(userId: string, key: string, value: unknown) {
  const sb = await supabaseServer();
  const { data: before } = await sb.from('admin_settings').select('value').eq('key', key).maybeSingle();
  const { error } = await sb.from('admin_settings').upsert({ key, value, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) done(P, { err: dbErr(error) });
  await logAudit(userId, 'setting.update', 'admin_settings', key, { old: before?.value ?? null, new: value });
}

export async function saveLegal(fd: FormData) {
  const s = await requireAdmin();
  const value: Record<string, string> = {};
  for (const d of DOCS) value[d] = fd.get(d) === 'approved' ? 'approved' : 'draft';
  await upsertSetting(s.userId, 'legal.status', value);
  done(P, { ok: 'Status for juridiske dokumenter gemt.' });
}

export async function saveAi(fd: FormData) {
  const s = await requireAdmin();
  await upsertSetting(s.userId, 'ai.enabled', fd.get('ai_enabled') === 'on');
  await upsertSetting(s.userId, 'ai.system_note', str(fd.get('ai_system_note')) ?? '');
  done(P, { ok: 'AI-indstillinger gemt.' });
}

export async function saveAccess(fd: FormData) {
  const s = await requireAdmin();
  await upsertSetting(s.userId, 'access.require_active_subscription', fd.get('require') === 'on');
  done(P, { ok: 'Adgangsindstilling gemt.' });
}

export async function saveContactEmail(fd: FormData) {
  const s = await requireAdmin();
  const email = str(fd.get('email'));
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) done(P, { err: 'Angiv en gyldig e-mailadresse.' });
  await upsertSetting(s.userId, 'site.contact_email', email);
  done(P, { ok: 'Kontakt-e-mail gemt.' });
}

export async function setUserRole(fd: FormData) {
  const s = await requireAdmin();
  const email = str(fd.get('email'))?.toLowerCase();
  const role = str(fd.get('role')) ?? '';
  if (!email) done(P, { err: 'Angiv en e-mailadresse.' });
  if (!ROLES.includes(role)) done(P, { err: 'Ugyldig rolle.' });

  let userId: string | null = null;
  try {
    const svc = supabaseService();
    for (let page = 1; page <= 50 && !userId; page++) {
      const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const hit = data.users.find((u) => (u.email ?? '').toLowerCase() === email);
      if (hit) userId = hit.id;
      if (data.users.length < 1000) break;
    }
  } catch (e) {
    done(P, { err: `Brugeropslag fejlede: ${e instanceof Error ? e.message : 'ukendt fejl'}` });
  }
  if (!userId) done(P, { err: 'Ingen bruger med den e-mailadresse.' });
  if (userId === s.userId && role !== 'admin') done(P, { err: 'Du kan ikke nedgradere din egen rolle.' });

  const sb = await supabaseServer();
  const { data: before } = await sb.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (!before) done(P, { err: 'Brugeren har ingen profil.' });
  if (before.role === role) done(P, { ok: 'Brugeren har allerede den rolle.' });
  const { error } = await sb.from('profiles').update({ role }).eq('id', userId);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'user.role_change', 'profiles', userId, { email, old: before.role, new: role });
  done(P, { ok: `Rollen er ændret til "${role}".` });
}
