'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toNum, toOre } from '@/lib/format';

const CATEGORIES = ['bank', 'realkredit', 'forsikring', 'energi', 'andet'];
const MEMBER_STATUSES = ['onboarding', 'active', 'paused', 'canceled'];

function done(memberId: string, kind: 'ok' | 'err', msg: string): never {
  revalidatePath(`/admin/medlemmer/${memberId}`);
  redirect(`/admin/medlemmer/${memberId}?${kind}=${encodeURIComponent(msg)}`);
}

export async function addSaving(formData: FormData) {
  const s = await requireStaff();
  const memberId = str(formData.get('member_id')) ?? '';
  const kind = str(formData.get('kind')) ?? '';
  const category = str(formData.get('category')) ?? '';
  const amount = toOre(str(formData.get('annual_amount')));
  const description = str(formData.get('description'));
  const docId = str(formData.get('evidence_document_id'));
  if (!memberId) redirect('/admin/medlemmer');
  if (kind !== 'potential' && kind !== 'realized') done(memberId, 'err', 'Ugyldig type besparelse.');
  if (!CATEGORIES.includes(category)) done(memberId, 'err', 'Vælg en kategori.');
  if (amount == null || amount <= 0) done(memberId, 'err', 'Angiv et årligt beløb større end 0 kr.');

  const sb = await supabaseServer();
  const row: Record<string, unknown> = { member_id: memberId, kind, category, annual_amount: amount, description };
  if (docId) {
    const { data: doc } = await sb.from('documents').select('id').eq('id', docId).eq('member_id', memberId).maybeSingle();
    if (!doc) done(memberId, 'err', 'Dokumentet tilhører ikke dette medlem.');
    row.evidence_document_id = docId;
  }
  if (kind === 'realized') {
    // Databasen kræver bevis og verifikation for realiserede besparelser.
    if (!docId) done(memberId, 'err', 'En realiseret besparelse kræver et dokument som bevis.');
    row.verified_by = s.userId;
    row.verified_at = new Date().toISOString();
  }
  const { data, error } = await sb.from('savings').insert(row).select('id').single();
  if (error) done(memberId, 'err', error.message);
  await logAudit(s.userId, kind === 'realized' ? 'saving.add_realized' : 'saving.add_potential', 'savings', data.id,
    { member_id: memberId, category, annual_amount: amount, evidence_document_id: docId });
  done(memberId, 'ok', kind === 'realized' ? 'Realiseret besparelse registreret og verificeret.' : 'Potentiel besparelse tilføjet.');
}

export async function addValuation(formData: FormData) {
  const s = await requireStaff();
  const memberId = str(formData.get('member_id')) ?? '';
  const propertyId = str(formData.get('property_id'));
  const source = str(formData.get('source'));
  const date = str(formData.get('valuation_date'));
  const estimate = toOre(str(formData.get('estimate')));
  const low = toOre(str(formData.get('low')));
  const high = toOre(str(formData.get('high')));
  const notes = str(formData.get('notes'));
  if (!memberId) redirect('/admin/medlemmer');
  if (!propertyId || !source || !date || estimate == null || estimate <= 0) done(memberId, 'err', 'Bolig, kilde, dato og vurdering er påkrævet.');
  if ((low != null && low > estimate) || (high != null && high < estimate)) done(memberId, 'err', 'Intervallet skal omkranse vurderingen (lav ≤ vurdering ≤ høj).');

  const sb = await supabaseServer();
  const { data: prop } = await sb.from('properties').select('id').eq('id', propertyId).eq('member_id', memberId).maybeSingle();
  if (!prop) done(memberId, 'err', 'Boligen tilhører ikke dette medlem.');
  const { data, error } = await sb.from('property_valuations').insert({
    property_id: propertyId, kind: 'professional', estimate, low, high, source, valuation_date: date, notes, created_by: s.userId,
  }).select('id').single();
  if (error) done(memberId, 'err', error.message);
  await logAudit(s.userId, 'valuation.add_professional', 'property_valuations', data.id, { member_id: memberId, property_id: propertyId, source, estimate, low, high, valuation_date: date });
  done(memberId, 'ok', 'Manuel vurdering registreret.');
}

export async function addRecommendation(formData: FormData) {
  const s = await requireStaff();
  const memberId = str(formData.get('member_id')) ?? '';
  const kind = str(formData.get('kind'));
  const title = str(formData.get('title'));
  const body = str(formData.get('body'));
  const propertyId = str(formData.get('property_id'));
  if (!memberId) redirect('/admin/medlemmer');
  if (!kind || !title) done(memberId, 'err', 'Type og titel er påkrævet.');
  const sb = await supabaseServer();
  if (propertyId) {
    const { data: prop } = await sb.from('properties').select('id').eq('id', propertyId).eq('member_id', memberId).maybeSingle();
    if (!prop) done(memberId, 'err', 'Boligen tilhører ikke dette medlem.');
  }
  const { data, error } = await sb.from('recommendations').insert({
    member_id: memberId, property_id: propertyId, kind, title, body, basis: { source: 'manual', created_by: s.userId },
  }).select('id').single();
  if (error) done(memberId, 'err', error.message);
  await logAudit(s.userId, 'recommendation.create', 'recommendations', data.id, { member_id: memberId, kind, title });
  done(memberId, 'ok', 'Anbefaling oprettet.');
}

export async function addNotification(formData: FormData) {
  const s = await requireStaff();
  const memberId = str(formData.get('member_id')) ?? '';
  const title = str(formData.get('title'));
  const body = str(formData.get('body'));
  const link = str(formData.get('link'));
  if (!memberId) redirect('/admin/medlemmer');
  if (!title) done(memberId, 'err', 'Titel er påkrævet.');
  if (link && !link.startsWith('/app')) done(memberId, 'err', 'Link skal være en intern sti, der starter med /app.');
  const sb = await supabaseServer();
  const { data, error } = await sb.from('notifications').insert({ member_id: memberId, kind: 'manual', title, body, link }).select('id').single();
  if (error) done(memberId, 'err', error.message);
  await logAudit(s.userId, 'notification.create_manual', 'notifications', data.id, { member_id: memberId, title });
  done(memberId, 'ok', 'Besked sendt til medlemmet.');
}

export async function changeMemberStatus(formData: FormData) {
  const s = await requireAdmin();
  const memberId = str(formData.get('member_id')) ?? '';
  const status = str(formData.get('status')) ?? '';
  if (!memberId) redirect('/admin/medlemmer');
  if (!MEMBER_STATUSES.includes(status)) done(memberId, 'err', 'Ugyldig status.');
  const sb = await supabaseServer();
  const { data: before } = await sb.from('members').select('status, canceled_at').eq('id', memberId).maybeSingle();
  if (!before) done(memberId, 'err', 'Medlemmet blev ikke fundet.');
  const patch: Record<string, unknown> = { status };
  if (status === 'canceled') patch.canceled_at = before.canceled_at ?? new Date().toISOString();
  else patch.canceled_at = null;
  const { error } = await sb.from('members').update(patch).eq('id', memberId);
  if (error) done(memberId, 'err', error.message);
  await logAudit(s.userId, 'member.change_status', 'members', memberId, { from: before.status, to: status });
  done(memberId, 'ok', 'Medlemsstatus ændret.');
}
