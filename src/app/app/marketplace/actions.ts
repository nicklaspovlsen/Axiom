'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { requestReferral, SHARE_FIELDS } from '@/lib/referrals';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';

export async function requestContact(formData: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const partnerId = str(formData.get('partner_id'));
  const fail = (m: string) => redirect(`/app/marketplace?err=${encodeURIComponent(m)}`);

  if (!partnerId) return fail('Partner mangler.');
  if (formData.get('consent') !== 'on') return fail('Du skal give samtykke for at anmode om kontakt.');

  const allowed = new Set(SHARE_FIELDS.map(([k]) => k));
  const fields = formData.getAll('fields').map(String).filter((f) => allowed.has(f));
  if (fields.length === 0) return fail('Vælg mindst én oplysning, der må deles.');

  // RLS viser kun aktive partnere
  const { data: partner } = await sb.from('partners').select('id, category, status').eq('id', partnerId).maybeSingle();
  if (!partner || partner.status !== 'active') return fail('Partneren er ikke tilgængelig.');

  const res = await requestReferral(sb, {
    memberId: s.memberId, partnerId: partner.id, category: partner.category,
    requestType: str(formData.get('request_type')) ?? 'Anmodning om kontakt',
    message: str(formData.get('message')), sharedFields: fields,
  });
  if (!res.ok) return fail(res.error);

  await logAudit(s.userId, 'referral.requested', 'partner', partner.id, { fields }).catch(() => {});
  revalidatePath('/app/marketplace');
  redirect('/app/marketplace?ok=1');
}
