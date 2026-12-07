'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { str, toNum, toOre } from '@/lib/format';

export async function saveProperty(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const address = str(fd.get('address'));
  if (!address) redirect('/app/bolig?fejl=adresse');
  const row: Record<string, unknown> = {
    address, address_id: str(fd.get('address_id')), postal_code: str(fd.get('postal_code')), city: str(fd.get('city')),
    property_type: str(fd.get('property_type')), area_m2: toNum(fd.get('area_m2')), rooms: toNum(fd.get('rooms')), floor: toNum(fd.get('floor')),
    has_elevator: fd.get('has_elevator') === 'on', has_balcony: fd.get('has_balcony') === 'on', energy_label: str(fd.get('energy_label')),
    condition: str(fd.get('condition')), purchase_date: str(fd.get('purchase_date')), purchase_price: toOre(str(fd.get('purchase_price'))),
    monthly_owner_cost: toOre(str(fd.get('monthly_owner_cost'))), monthly_energy_cost: toOre(str(fd.get('monthly_energy_cost'))),
  };
  const note = str(fd.get('renovations'));
  if (note !== null || id) row.renovations = note ? [{ note }] : [];

  const file = fd.get('photo');
  if (file instanceof File && file.size > 0) {
    if (file.size > 8 * 1024 * 1024 || !file.type.startsWith('image/')) redirect('/app/bolig?fejl=billede');
    const path = `${s.memberId}/property/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]/g, '_')}`;
    const { error } = await sb.storage.from('documents').upload(path, file, { contentType: file.type });
    if (!error) row.image_path = path;
  }
  if (id) await sb.from('properties').update(row).eq('id', id).eq('member_id', s.memberId);
  else {
    const { count } = await sb.from('properties').select('id', { count: 'exact', head: true }).eq('member_id', s.memberId);
    await sb.from('properties').insert({ ...row, member_id: s.memberId, is_primary: (count ?? 0) === 0 });
  }
  revalidatePath('/app', 'layout');
  redirect('/app/bolig?gemt=1');
}

export async function setPrimary(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return;
  await sb.from('properties').update({ is_primary: false }).eq('member_id', s.memberId);
  await sb.from('properties').update({ is_primary: true }).eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app', 'layout');
}

export async function addValuation(fd: FormData) {
  await requireMember();
  const sb = await supabaseServer();
  const property_id = str(fd.get('property_id'));
  const estimate = toOre(str(fd.get('estimate')));
  if (!property_id || estimate == null) redirect('/app/bolig?fejl=vurdering');
  await sb.from('property_valuations').insert({
    property_id, kind: 'manual', estimate, low: toOre(str(fd.get('low'))), high: toOre(str(fd.get('high'))),
    source: 'Eget skøn', valuation_date: str(fd.get('valuation_date')) ?? new Date().toISOString().slice(0, 10), notes: str(fd.get('notes')),
  });
  revalidatePath('/app', 'layout');
  redirect('/app/bolig?gemt=1');
}

export async function deleteProperty(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return;
  const { data: p } = await sb.from('properties').select('id, is_primary, image_path').eq('id', id).eq('member_id', s.memberId).maybeSingle();
  if (!p) redirect('/app/bolig');
  // Låner, forsikringer, vurderinger og dokumenter knyttet til boligen slettes med (on delete cascade/set null i databasen).
  await sb.from('properties').delete().eq('id', id).eq('member_id', s.memberId);
  if (p.image_path) await sb.storage.from('documents').remove([p.image_path]);
  if (p.is_primary) {
    const { data: next } = await sb.from('properties').select('id').eq('member_id', s.memberId).order('created_at').limit(1);
    if (next?.[0]) await sb.from('properties').update({ is_primary: true }).eq('id', next[0].id).eq('member_id', s.memberId);
  }
  revalidatePath('/app', 'layout');
  redirect('/app/bolig?fjernet=1');
}
