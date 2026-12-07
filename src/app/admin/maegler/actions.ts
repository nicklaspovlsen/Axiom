'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toOre } from '@/lib/format';

const STATUSES = ['requested', 'valuation', 'preparation', 'listed', 'offers', 'sold', 'handover', 'completed', 'canceled'];
const KINDS = ['viewing', 'buyer_interest', 'offer', 'negotiation', 'document', 'milestone', 'note'];

function done(kind: 'ok' | 'err', msg: string, back: string): never {
  revalidatePath('/admin/maegler');
  const sep = back.includes('?') ? '&' : '?';
  redirect(`${back}${sep}${kind}=${encodeURIComponent(msg)}`);
}
const backUrl = (fd: FormData) => {
  const b = str(fd.get('back'));
  return b && b.startsWith('/admin/maegler') ? b : '/admin/maegler';
};

export async function updateSale(formData: FormData) {
  const s = await requireStaff();
  const back = backUrl(formData);
  const id = str(formData.get('sale_id'));
  if (!id) done('err', 'Salgssag mangler.', back);
  const status = str(formData.get('status')) ?? '';
  const visibility = str(formData.get('visibility')) ?? '';
  const askingRaw = str(formData.get('asking_price'));
  const asking = toOre(askingRaw);
  const advisorId = str(formData.get('advisor_id'));
  const notes = str(formData.get('notes'));
  if (!STATUSES.includes(status)) done('err', 'Ugyldig status.', back);
  if (visibility !== 'public' && visibility !== 'discreet') done('err', 'Ugyldig synlighed.', back);
  if (askingRaw && (asking == null || asking < 0)) done('err', 'Ugyldig udbudspris.', back);

  const sb = await supabaseServer();
  if (advisorId) {
    const { data: adv } = await sb.from('profiles').select('id').eq('id', advisorId).in('role', ['advisor', 'admin']).maybeSingle();
    if (!adv) done('err', 'Den valgte rådgiver findes ikke.', back);
  }
  const { data: before } = await sb.from('property_sales').select('status, visibility, asking_price, advisor_id, notes').eq('id', id).maybeSingle();
  if (!before) done('err', 'Salgssagen blev ikke fundet.', back);
  const after = { status, visibility, asking_price: asking, advisor_id: advisorId, notes };
  const { error } = await sb.from('property_sales').update(after).eq('id', id);
  if (error) done('err', error.message, back);
  await logAudit(s.userId, 'sale.update', 'property_sales', id, { before, after });
  done('ok', 'Salgssagen er opdateret.', back);
}

export async function addSaleActivity(formData: FormData) {
  const s = await requireStaff();
  const back = backUrl(formData);
  const saleId = str(formData.get('sale_id'));
  const kind = str(formData.get('kind')) ?? '';
  const title = str(formData.get('title'));
  const detail = str(formData.get('detail'));
  const visible = formData.get('visible_to_member') === 'on';
  if (!saleId) done('err', 'Salgssag mangler.', back);
  if (!KINDS.includes(kind) || !title) done('err', 'Type og titel er påkrævet.', back);
  const sb = await supabaseServer();
  const { data, error } = await sb.from('sale_activities').insert({
    sale_id: saleId, kind, title, detail, visible_to_member: visible, created_by: s.userId,
  }).select('id').single();
  if (error) done('err', error.message, back);
  await logAudit(s.userId, 'sale.add_activity', 'sale_activities', data.id, { sale_id: saleId, kind, title, visible_to_member: visible });
  done('ok', 'Aktivitet tilføjet.', back);
}
