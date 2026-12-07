'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';
import { getSetting } from '@/lib/settings';
import { randomBytes } from 'node:crypto';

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

  const { data: prop } = await sb.from('properties').select('*').eq('id', propertyId).eq('member_id', s.memberId).maybeSingle();
  if (!prop) return fail('Boligen blev ikke fundet.');
  const partnerId = str(formData.get('partner_id'));
  const parts = formData.getAll('share').map(String);
  const docIds = formData.getAll('doc').map(String);
  if (partnerId && fd_has(parts) && formData.get('share_consent') !== 'on') return fail('Du skal give samtykke for at dele dine oplysninger.');

  const extra = str(formData.get('notes'));
  const notes = extra ? `${TYPES[type]}\n${extra}` : TYPES[type];
  const { data: sale, error } = await sb.from('property_sales').insert({
    member_id: s.memberId, property_id: propertyId, status: 'requested', visibility, notes, partner_id: partnerId,
  }).select('id').single();
  if (error) return fail(error.message);

  // Datapakke til samarbejdsmægleren: kun det, medlemmet selv har valgt, via et tidsbegrænset link.
  if (partnerId && fd_has(parts)) {
    const snap: Record<string, unknown> = { shared: parts, created: new Date().toISOString() };
    if (parts.includes('contact')) {
      const { data: pr } = await sb.from('profiles').select('full_name, phone').eq('id', s.userId).single();
      snap.contact = { name: pr?.full_name ?? null, email: s.email, phone: pr?.phone ?? null };
    }
    if (parts.includes('property')) {
      snap.property = { address: prop.address, postal_code: prop.postal_code, city: prop.city, property_type: prop.property_type, area_m2: prop.area_m2, rooms: prop.rooms, floor: prop.floor, has_elevator: prop.has_elevator, has_balcony: prop.has_balcony, energy_label: prop.energy_label, condition: prop.condition, monthly_owner_cost: prop.monthly_owner_cost };
    }
    if (parts.includes('purchase')) snap.purchase = { date: prop.purchase_date, price: prop.purchase_price };
    if (parts.includes('renovations')) snap.renovations = prop.renovations;
    const validDocs = docIds.length ? ((await sb.from('documents').select('id').eq('member_id', s.memberId).in('id', docIds)).data ?? []).map((d) => d.id) : [];
    const days = Number(await getSetting<number>('share.expiry_days', 14)) || 14;
    const { data: cons } = await sb.from('consents').insert({ member_id: s.memberId, kind: 'partner_sharing', partner_id: partnerId, granted: true, shared_fields: parts, text_version: 'udkast' }).select('id').single();
    const { error: se } = await sb.from('sale_shares').insert({
      member_id: s.memberId, property_id: propertyId, sale_id: sale?.id, partner_id: partnerId, token: randomBytes(24).toString('hex'),
      snapshot: snap, document_ids: validDocs, include_photo: parts.includes('photo'), expires_at: new Date(Date.now() + days * 86400000).toISOString(),
    });
    if (se || !cons) return fail('Salgssagen er oprettet, men datapakken kunne ikke gemmes. Kontakt os.');
  }

  await logAudit(s.userId, 'sale.requested', 'property_sale', sale?.id, { type, visibility }).catch(() => {});
  revalidatePath('/app/saelg');
  redirect('/app/saelg?ok=1');
}

const fd_has = (parts: string[]) => parts.length > 0;

export async function revokeShare(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (id) await sb.from('sale_shares').update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app/saelg');
  redirect('/app/saelg?ok=2');
}
