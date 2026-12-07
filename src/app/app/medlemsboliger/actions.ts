'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { str, toOre } from '@/lib/format';

const back = (q: string) => redirect(`/app/medlemsboliger?${q}`);

export async function publishListing(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const property_id = str(fd.get('property_id'));
  if (!property_id) return back('err=Vælg+en+bolig');
  if (fd.get('consent') !== 'on') return back('err=Du+skal+give+samtykke+til+at+vise+boligen');
  const { data: p } = await sb.from('properties').select('postal_code, city, property_type, area_m2, rooms, floor, energy_label').eq('id', property_id).eq('member_id', s.memberId).maybeSingle();
  if (!p) return back('err=Boligen+blev+ikke+fundet');
  const row = { ...p, property_id, member_id: s.memberId, status: 'active', asking_price: toOre(str(fd.get('asking_price'))), note: str(fd.get('note'))?.slice(0, 600) ?? null, consent_at: new Date().toISOString() };
  const { error } = await sb.from('member_listings').upsert(row, { onConflict: 'property_id' });
  if (error) return back('err=Kunne+ikke+gemme');
  revalidatePath('/app/medlemsboliger');
  back('ok=1');
}

export async function withdrawListing(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (id) await sb.from('member_listings').delete().eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app/medlemsboliger');
  back('ok=2');
}

export async function showInterest(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const listing_id = str(fd.get('listing_id'));
  if (!listing_id) return;
  if (fd.get('consent') !== 'on') return back('err=Du+skal+acceptere+at+AXIOM+m%C3%A5+kontakte+dig');
  const { error } = await sb.from('listing_interests').upsert({ listing_id, member_id: s.memberId, message: str(fd.get('message'))?.slice(0, 600) ?? null }, { onConflict: 'listing_id,member_id', ignoreDuplicates: true });
  if (error) return back('err=Kunne+ikke+sende+interessen');
  revalidatePath('/app/medlemsboliger');
  back('ok=3');
}
