'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty, requestReferral, SHARE_FIELDS } from '@/lib/referrals';
import { toOre, str } from '@/lib/format';
import { logAudit } from '@/lib/audit';

const BASE = '/app/forsikring';
const REQUEST_TYPES = ['Gennemgang af nuværende forsikringer', 'Konkurrerende forsikringstilbud', 'Gennemgang af dækning'];
const done = (ok?: string, fejl?: string): never => {
  revalidatePath(BASE);
  redirect(ok ? `${BASE}?ok=${encodeURIComponent(ok)}` : `${BASE}?fejl=${encodeURIComponent(fejl ?? 'Noget gik galt')}`);
};

export async function savePolicy(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const prop = await primaryProperty(sb, s.memberId);
  if (!prop) return done(undefined, 'Tilføj først din primære bolig.');
  const coverage = (str(fd.get('coverage')) ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  const row = {
    insurer: str(fd.get('insurer')), policy_type: str(fd.get('policy_type')),
    annual_premium: toOre(str(fd.get('annual_premium'))), deductible: toOre(str(fd.get('deductible'))),
    renewal_date: str(fd.get('renewal_date')), coverage,
  };
  const id = str(fd.get('id'));
  const { error } = id
    ? await sb.from('insurance_policies').update(row).eq('id', id).eq('property_id', prop.id)
    : await sb.from('insurance_policies').insert({ ...row, property_id: prop.id });
  if (error) return done(undefined, error.message);
  await logAudit(s.userId, id ? 'policy.update' : 'policy.create', 'insurance_policies', id ?? undefined);
  return done(id ? 'Policen er opdateret.' : 'Policen er tilføjet.');
}

export async function deletePolicy(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return done(undefined, 'Police mangler.');
  const { error } = await sb.from('insurance_policies').delete().eq('id', id);
  if (error) return done(undefined, error.message);
  await logAudit(s.userId, 'policy.delete', 'insurance_policies', id);
  return done('Policen er slettet.');
}

export async function requestInsuranceReferral(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  if (fd.get('consent') !== 'on') return done(undefined, 'Du skal give samtykke for at sende en anmodning.');
  const partnerId = str(fd.get('partner_id'));
  const requestType = str(fd.get('request_type'));
  if (!partnerId || !requestType || !REQUEST_TYPES.includes(requestType)) return done(undefined, 'Vælg partner og type af anmodning.');
  const { data: partner } = await sb.from('partners').select('id, category').eq('id', partnerId).eq('status', 'active').eq('category', 'forsikring').maybeSingle();
  if (!partner) return done(undefined, 'Partneren er ikke tilgængelig.');
  const allowed = SHARE_FIELDS.map(([k]) => k);
  const shared = fd.getAll('share').map(String).filter((k) => allowed.includes(k));
  const r = await requestReferral(sb, { memberId: s.memberId, partnerId, category: 'forsikring', requestType, message: str(fd.get('message')), sharedFields: shared });
  if (!r.ok) return done(undefined, r.error);
  await logAudit(s.userId, 'referral.request', 'partner_referrals', undefined, { partnerId, category: 'forsikring', shared });
  return done('Din anmodning er sendt. Du kan følge status nedenfor.');
}
