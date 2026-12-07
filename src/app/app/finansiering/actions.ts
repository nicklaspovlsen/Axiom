'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty, requestReferral, SHARE_FIELDS } from '@/lib/referrals';
import { toOre, str, toNum } from '@/lib/format';
import { logAudit } from '@/lib/audit';

const BASE = '/app/finansiering';
const REQUEST_TYPES = [
  'Gennemgang af nuværende finansiering', 'Konkurrerende banktilbud', 'Rådgivning om låneomlægning',
  'Finansiering af boligforbedringer', 'Finansiering af fremtidigt boligkøb',
];
const done = (ok?: string, fejl?: string): never => {
  revalidatePath(BASE);
  redirect(ok ? `${BASE}?ok=${encodeURIComponent(ok)}` : `${BASE}?fejl=${encodeURIComponent(fejl ?? 'Noget gik galt')}`);
};


export async function saveLoan(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const prop = await primaryProperty(sb, s.memberId);
  if (!prop) return done(undefined, 'Tilføj først din primære bolig.');
  const kind = str(fd.get('lender_kind'));
  const term = toNum(fd.get('term_years'));
  const row = {
    lender: str(fd.get('lender')),
    lender_kind: kind === 'bank' || kind === 'realkredit' ? kind : null,
    loan_type: str(fd.get('loan_type')),
    balance: toOre(str(fd.get('balance'))),
    interest_rate: toNum(fd.get('interest_rate')),
    contribution_rate: toNum(fd.get('contribution_rate')),
    amortization: str(fd.get('amortization')),
    term_years: term == null ? null : Math.round(term),
    monthly_payment: toOre(str(fd.get('monthly_payment'))),
  };
  const id = str(fd.get('id'));
  const { error } = id
    ? await sb.from('mortgage_loans').update(row).eq('id', id).eq('property_id', prop.id)
    : await sb.from('mortgage_loans').insert({ ...row, property_id: prop.id });
  if (error) return done(undefined, error.message);
  await logAudit(s.userId, id ? 'loan.update' : 'loan.create', 'mortgage_loans', id ?? undefined);
  return done(id ? 'Lånet er opdateret.' : 'Lånet er tilføjet.');
}

export async function deleteLoan(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return done(undefined, 'Lån mangler.');
  const { error } = await sb.from('mortgage_loans').delete().eq('id', id);
  if (error) return done(undefined, error.message);
  await logAudit(s.userId, 'loan.delete', 'mortgage_loans', id);
  return done('Lånet er slettet.');
}

export async function requestFinanceReferral(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  if (fd.get('consent') !== 'on') return done(undefined, 'Du skal give samtykke for at sende en anmodning.');
  const partnerId = str(fd.get('partner_id'));
  const requestType = str(fd.get('request_type'));
  if (!partnerId || !requestType || !REQUEST_TYPES.includes(requestType)) return done(undefined, 'Vælg partner og type af anmodning.');
  const { data: partner } = await sb.from('partners').select('id, category').eq('id', partnerId).eq('status', 'active').maybeSingle();
  if (!partner || (partner.category !== 'bank' && partner.category !== 'realkredit')) return done(undefined, 'Partneren er ikke tilgængelig.');
  const allowed = SHARE_FIELDS.map(([k]) => k);
  const shared = fd.getAll('share').map(String).filter((k) => allowed.includes(k));
  const r = await requestReferral(sb, { memberId: s.memberId, partnerId, category: partner.category, requestType, message: str(fd.get('message')), sharedFields: shared });
  if (!r.ok) return done(undefined, r.error);
  await logAudit(s.userId, 'referral.request', 'partner_referrals', undefined, { partnerId, category: partner.category, shared });
  return done('Din anmodning er sendt. Du kan følge status nedenfor.');
}
