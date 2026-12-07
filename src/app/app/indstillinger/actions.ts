'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseService } from '@/lib/supabase/admin';
import { getSetting } from '@/lib/settings';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';

const back = (q: string) => redirect(`/app/indstillinger?${q}`);

export async function saveProfile(formData: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const { error } = await sb.from('profiles').update({ full_name: str(formData.get('full_name')), phone: str(formData.get('phone')) }).eq('id', s.userId);
  if (error) return back(`err=${encodeURIComponent(error.message)}`);
  revalidatePath('/app/indstillinger');
  revalidatePath('/app', 'layout');
  back('ok=profil');
}

export async function savePreferences(formData: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const kinds = await getSetting<string[]>('notifications.kinds', []);
  const { data: existing } = await sb.from('notification_preferences').select('prefs').eq('member_id', s.memberId).maybeSingle();
  const old = (existing?.prefs ?? {}) as Record<string, { dashboard?: boolean; email?: boolean; push?: boolean }>;
  const prefs: Record<string, { dashboard: boolean; email: boolean; push: boolean }> = {};
  for (const k of kinds) {
    prefs[k] = {
      dashboard: formData.get(`${k}__dashboard`) === 'on',
      email: formData.get(`${k}__email`) === 'on',
      push: Boolean(old[k]?.push), // push er ikke bygget; eksisterende værdi bevares
    };
  }
  const { error } = await sb.from('notification_preferences').upsert({ member_id: s.memberId, prefs });
  if (error) return back(`err=${encodeURIComponent(error.message)}`);
  revalidatePath('/app/indstillinger');
  back('ok=praef');
}

export async function revokeConsent(formData: FormData) {
  const s = await requireMember();
  const id = str(formData.get('id'));
  if (!id) return;
  const sb = await supabaseServer();
  const { error } = await sb.from('consents').update({ granted: false, revoked_at: new Date().toISOString() })
    .eq('id', id).eq('member_id', s.memberId).eq('granted', true);
  if (error) return back(`err=${encodeURIComponent(error.message)}`);
  await logAudit(s.userId, 'consent.revoked', 'consent', id).catch(() => {});
  revalidatePath('/app/indstillinger');
  back('ok=samtykke');
}

async function listAll(sv: ReturnType<typeof supabaseService>, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const { data } = await sv.storage.from('documents').list(prefix, { limit: 1000 });
  for (const o of data ?? []) {
    const path = `${prefix}/${o.name}`;
    if (o.id) out.push(path); else out.push(...(await listAll(sv, path)));
  }
  return out;
}

export async function deleteAccount(formData: FormData) {
  const s = await requireMember();
  if (str(formData.get('confirm')) !== 'SLET') return back('err=' + encodeURIComponent('Skriv SLET for at bekræfte.'));

  const sv = supabaseService();
  const paths = await listAll(sv, s.memberId);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sv.storage.from('documents').remove(paths.slice(i, i + 100));
    if (error) return back('err=' + encodeURIComponent('Filer kunne ikke slettes: ' + error.message));
  }
  await sv.from('audit_logs').insert({ actor_id: null, action: 'account.deleted', entity: 'member', entity_id: s.memberId, details: { memberId: s.memberId } });
  const { error } = await sv.auth.admin.deleteUser(s.userId);
  if (error) return back('err=' + encodeURIComponent('Kontoen kunne ikke slettes: ' + error.message));

  try { const sb = await supabaseServer(); await sb.auth.signOut(); } catch { /* sessionen er allerede ugyldig */ }
  redirect('/');
}
