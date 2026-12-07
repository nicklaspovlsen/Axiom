'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';

const TYPES: Record<string, string> = {
  valuation: 'Anmodning: salgsvurdering',
  meeting: 'Anmodning: møde med ejendomsmægler',
};

export async function requestSale(formData: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const fail = (m: string) => redirect(`/app/saelg?err=${encodeURIComponent(m)}`);

  const propertyId = str(formData.get('property_id'));
  const type = str(formData.get('type')) ?? '';
  const visibility = str(formData.get('visibility'));
  if (!propertyId) return fail('Vælg en bolig.');
  if (!TYPES[type]) return fail('Vælg en anmodningstype.');
  if (visibility !== 'public' && visibility !== 'discreet') return fail('Vælg synlighed.');

  const { data: prop } = await sb.from('properties').select('id').eq('id', propertyId).eq('member_id', s.memberId).maybeSingle();
  if (!prop) return fail('Boligen blev ikke fundet.');

  const extra = str(formData.get('notes'));
  const notes = extra ? `${TYPES[type]}\n${extra}` : TYPES[type];
  const { data: sale, error } = await sb.from('property_sales').insert({
    member_id: s.memberId, property_id: propertyId, status: 'requested', visibility, notes,
  }).select('id').single();
  if (error) return fail(error.message);

  await logAudit(s.userId, 'sale.requested', 'property_sale', sale?.id, { type, visibility }).catch(() => {});
  revalidatePath('/app/saelg');
  redirect('/app/saelg?ok=1');
}
