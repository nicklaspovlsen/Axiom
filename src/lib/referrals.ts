import { supabaseServer } from '@/lib/supabase/server';
import { dispatchReferral } from '@/lib/partner-dispatch';

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export async function primaryProperty(sb: Sb, memberId: string) {
  const { data } = await sb.from('properties').select('*').eq('member_id', memberId).eq('is_primary', true).limit(1).maybeSingle();
  return data;
}

// Opretter først et konkret, aktivt samtykke til deling med netop denne partner, og derefter henvisningen.
// RLS afviser henvisningen, hvis samtykket mangler eller er tilbagekaldt.
export async function requestReferral(sb: Sb, a: {
  memberId: string; partnerId: string | null; category: string; requestType: string; message?: string | null; sharedFields: string[];
}) {
  const { data: consent, error: ce } = await sb.from('consents').insert({
    member_id: a.memberId, kind: 'partner_sharing', partner_id: a.partnerId, granted: true, shared_fields: a.sharedFields, text_version: 'udkast',
  }).select('id').single();
  if (ce || !consent) return { ok: false as const, error: ce?.message ?? 'Samtykke kunne ikke gemmes' };
  const { data: ref, error } = await sb.from('partner_referrals').insert({
    member_id: a.memberId, partner_id: a.partnerId, consent_id: consent.id, category: a.category, request_type: a.requestType, message: a.message ?? null,
  }).select('id').single();
  if (error || !ref) return { ok: false as const, error: error?.message ?? 'Henvisning kunne ikke gemmes' };
  if (a.partnerId) await dispatchReferral(ref.id); // sender kun hvis partneren har en aktiv API-kobling
  return { ok: true as const };
}

export const SHARE_FIELDS: [string, string][] = [
  ['name', 'Navn'], ['email', 'E-mail'], ['phone', 'Telefonnummer'], ['address', 'Boligens adresse og data'],
  ['loans', 'Oplysninger om mine lån'], ['insurance', 'Oplysninger om mine forsikringer'],
];
