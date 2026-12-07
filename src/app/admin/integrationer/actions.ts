'use server';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/integrationer';

export async function saveDataSource(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const key = str(fd.get('key'));
  const dataSource = str(fd.get('data_source'));
  if (!key) done(P, { err: 'Mangler nøgle.' });
  const { data: before } = await sb.from('integrations').select('data_source').eq('key', key).maybeSingle();
  if (!before) done(P, { err: 'Integrationen findes ikke i databasen.' });
  const { error } = await sb.from('integrations').update({ data_source: dataSource, updated_at: new Date().toISOString() }).eq('key', key);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'integration.data_source', 'integrations', key, { old: before.data_source, new: dataSource });
  done(P, { ok: 'Datakilde opdateret. Det ændrer ikke integrationens status, som afhænger af miljøvariabler.' });
}
