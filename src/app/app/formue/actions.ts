'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { str, toNum, toOre } from '@/lib/format';

const KINDS = ['stock', 'fund', 'crypto', 'cash', 'pension', 'other', 'debt'];
const KIND_WORDS: Record<string, string> = { aktie: 'stock', aktier: 'stock', stock: 'stock', fond: 'fund', fund: 'fund', etf: 'fund', krypto: 'crypto', crypto: 'crypto', kontant: 'cash', kontanter: 'cash', konto: 'cash', cash: 'cash', pension: 'pension', andet: 'other', other: 'other', gæld: 'debt', gaeld: 'debt', debt: 'debt' };

export async function addAsset(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const kind = str(fd.get('kind')) ?? ''; const name = str(fd.get('name'));
  if (!KINDS.includes(kind) || !name) redirect('/app/formue?err=Angiv+type+og+navn');
  const qty = toNum(fd.get('quantity')); const value = toOre(str(fd.get('value')));
  if (kind === 'crypto' ? (qty == null) : (value == null)) redirect('/app/formue?err=' + encodeURIComponent(kind === 'crypto' ? 'Angiv antal' : 'Angiv værdi'));
  await sb.from('member_assets').insert({ member_id: s.memberId, kind, name, symbol: str(fd.get('symbol'))?.toUpperCase() ?? null, quantity: qty, value, as_of: str(fd.get('as_of')) ?? new Date().toISOString().slice(0, 10) });
  revalidatePath('/app/formue');
  redirect('/app/formue?ok=Tilføjet');
}

// CSV: type;navn;antal;værdi i kr.;symbol (første linje kan være overskrift)
export async function importCsv(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const text = str(fd.get('csv')) ?? '';
  const rows: Record<string, unknown>[] = [];
  for (const line of text.split(/\r?\n/).slice(0, 500)) {
    const c = line.split(/[;\t]/).map((x) => x.trim());
    const kind = KIND_WORDS[(c[0] ?? '').toLowerCase()];
    if (!kind || !c[1]) continue;
    rows.push({ member_id: s.memberId, kind, name: c[1].slice(0, 120), quantity: toNum(c[2] || null), value: toOre(c[3] || null), symbol: c[4] ? c[4].toUpperCase().slice(0, 12) : null, source: 'csv' });
  }
  if (!rows.length) redirect('/app/formue?err=Ingen+gyldige+linjer.+Brug+type%3Bnavn%3Bantal%3Bv%C3%A6rdi%3Bsymbol');
  await sb.from('member_assets').insert(rows);
  revalidatePath('/app/formue');
  redirect(`/app/formue?ok=${rows.length}+poster+importeret`);
}

export async function deleteAsset(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (id) await sb.from('member_assets').delete().eq('id', id).eq('member_id', s.memberId);
  revalidatePath('/app/formue');
  redirect('/app/formue?ok=Slettet');
}
