'use server';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toOre } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/partnere';
const CATEGORIES = ['bank','realkredit','forsikring','pension','maegler','arkitekt','entreprenoer','haandvaerker','koekken','interioer','energi','flytning','boligadvokat','byggesagkyndig'];
const PSTATUS = ['draft', 'active', 'paused'];
const MODELS = ['annual_fee', 'per_qualified_referral', 'per_completed_customer', 'custom'];
const ASTATUS = ['draft', 'active', 'ended'];
const RSTATUS = ['requested', 'sent', 'in_contact', 'offer_received', 'completed', 'declined', 'canceled'];

export async function savePartner(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const name = str(fd.get('name'));
  const category = str(fd.get('category')) ?? '';
  const status = str(fd.get('status')) ?? 'draft';
  if (!name) done(P, { err: 'Navn skal udfyldes.' });
  if (!CATEGORIES.includes(category)) done(P, { err: 'Vælg en gyldig kategori.' });
  if (!PSTATUS.includes(status)) done(P, { err: 'Ugyldig status.' });

  if (row_webhook_bad(fd)) done(P, { err: 'Webhook-URL skal starte med https://' });

  if (status === 'active') {
    const { count } = id
      ? await sb.from('partner_agreements').select('id', { count: 'exact', head: true }).eq('partner_id', id).eq('status', 'active')
      : { count: 0 };
    if (!count) done(P, { err: `"${name}" kan ikke sættes til aktiv, før partneren har mindst én aftale med status "Aktiv". Opret og aktivér en aftale først.` });
  }

  const row = {
    name, category, status,
    integration_mode: str(fd.get('integration_mode')) === 'webhook' ? 'webhook' : 'manual',
    webhook_url: str(fd.get('webhook_url')), env_prefix: (str(fd.get('env_prefix')) ?? '').toUpperCase().replace(/[^A-Z0-9_]/g, '') || null,
    description: str(fd.get('description')), website: str(fd.get('website')), contact_email: str(fd.get('contact_email')),
  };
  if (id) {
    const { error } = await sb.from('partners').update(row).eq('id', id);
    if (error) done(P, { err: dbErr(error) });
    await logAudit(s.userId, 'partner.update', 'partners', id, row);
  } else {
    const { data, error } = await sb.from('partners').insert(row).select('id').single();
    if (error || !data) done(P, { err: dbErr(error ?? { message: 'ukendt' }) });
    await logAudit(s.userId, 'partner.create', 'partners', data.id, row);
  }
  done(P, { ok: 'Partner gemt.' });
}

export async function deletePartner(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) done(P, { err: 'Mangler id.' });
  const { error } = await sb.from('partners').delete().eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'partner.delete', 'partners', id);
  done(P, { ok: 'Partner slettet (inkl. aftaler).' });
}

// Sikrer at en aktiv partner altid har mindst én aktiv aftale.
async function wouldOrphanActivePartner(partnerId: string, exceptAgreementId: string | null, newStatus: string | null) {
  const sb = await supabaseServer();
  const { data: p } = await sb.from('partners').select('status').eq('id', partnerId).maybeSingle();
  if (p?.status !== 'active') return false;
  const { data: others } = await sb.from('partner_agreements').select('id').eq('partner_id', partnerId).eq('status', 'active');
  const remaining = (others ?? []).filter((a: { id: string }) => a.id !== exceptAgreementId).length + (newStatus === 'active' ? 1 : 0);
  return remaining === 0;
}

export async function saveAgreement(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const partnerId = str(fd.get('partner_id'));
  const model = str(fd.get('model')) ?? '';
  const status = str(fd.get('status')) ?? 'draft';
  if (!partnerId) done(P, { err: 'Mangler partner.' });
  if (!MODELS.includes(model)) done(P, { err: 'Vælg en gyldig aftalemodel.' });
  if (!ASTATUS.includes(status)) done(P, { err: 'Ugyldig aftalestatus.' });
  const amountRaw = str(fd.get('amount'));
  const amount = toOre(amountRaw);
  if (amountRaw && amount == null) done(P, { err: 'Beløbet er ugyldigt.' });
  const starts = str(fd.get('starts_on')), ends = str(fd.get('ends_on'));
  if (starts && ends && ends < starts) done(P, { err: 'Slutdato kan ikke ligge før startdato.' });
  if (status !== 'active' && id && await wouldOrphanActivePartner(partnerId, id, status)) {
    done(P, { err: 'Partneren er aktiv og skal have mindst én aktiv aftale. Sæt partneren til kladde/pause før aftalen deaktiveres.' });
  }
  const row = { partner_id: partnerId, model, amount, terms: str(fd.get('terms')), member_benefit: str(fd.get('member_benefit')), starts_on: starts, ends_on: ends, status };
  if (id) {
    const { error } = await sb.from('partner_agreements').update(row).eq('id', id);
    if (error) done(P, { err: dbErr(error) });
    await logAudit(s.userId, 'partner_agreement.update', 'partner_agreements', id, row);
  } else {
    const { data, error } = await sb.from('partner_agreements').insert(row).select('id').single();
    if (error || !data) done(P, { err: dbErr(error ?? { message: 'ukendt' }) });
    await logAudit(s.userId, 'partner_agreement.create', 'partner_agreements', data.id, row);
  }
  done(P, { ok: 'Aftale gemt.' });
}

export async function deleteAgreement(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const partnerId = str(fd.get('partner_id'));
  if (!id || !partnerId) done(P, { err: 'Mangler id.' });
  if (await wouldOrphanActivePartner(partnerId, id, null)) {
    done(P, { err: 'Partneren er aktiv og skal have mindst én aktiv aftale. Sæt partneren til kladde/pause før aftalen slettes.' });
  }
  const { error } = await sb.from('partner_agreements').delete().eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'partner_agreement.delete', 'partner_agreements', id, { partner_id: partnerId });
  done(P, { ok: 'Aftale slettet.' });
}

export async function setReferralStatus(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const status = str(fd.get('status')) ?? '';
  if (!id || !RSTATUS.includes(status)) done(P, { err: 'Ugyldig status.' });
  const { data: before } = await sb.from('partner_referrals').select('status').eq('id', id).maybeSingle();
  const { error } = await sb.from('partner_referrals').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'partner_referral.status', 'partner_referrals', id, { from: before?.status ?? null, to: status });
  done(P, { ok: 'Henvisningens status er opdateret.' });
}


function row_webhook_bad(fd: FormData) { const u = str(fd.get('webhook_url')); return !!u && !/^https:\/\//.test(u); }
