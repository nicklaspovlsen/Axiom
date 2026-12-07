'use server';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toOre } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/indhold';

interface Section { heading: string; body: string; source: string; source_date: string }

function readSections(fd: FormData): { sections: Section[]; incomplete: number[] } {
  const h = fd.getAll('s_heading'), b = fd.getAll('s_body'), so = fd.getAll('s_source'), d = fd.getAll('s_date');
  const sections: Section[] = [];
  const incomplete: number[] = [];
  for (let i = 0; i < h.length; i++) {
    const s = {
      heading: String(h[i] ?? '').trim(), body: String(b[i] ?? '').trim(),
      source: String(so[i] ?? '').trim(), source_date: String(d[i] ?? '').trim(),
    };
    if (!s.heading && !s.body && !s.source && !s.source_date) continue; // tom række
    sections.push(s);
    if (!s.heading || !s.body || !s.source || !s.source_date) incomplete.push(sections.length);
  }
  return { sections, incomplete };
}

export async function saveReport(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const title = str(fd.get('title'));
  const wantPublish = str(fd.get('status')) === 'published';
  if (!title) done(P, { err: 'Titel skal udfyldes.' });
  const { sections, incomplete } = readSections(fd);
  const ps = str(fd.get('period_start')), pe = str(fd.get('period_end'));
  if (ps && pe && pe < ps) done(P, { err: 'Periodens slutdato kan ikke ligge før startdatoen.' });
  if (wantPublish) {
    if (sections.length === 0) done(P, { err: 'En rapport kan ikke publiceres uden sektioner.' });
    if (incomplete.length) done(P, { err: `Kan ikke publiceres: sektion ${incomplete.join(', ')} mangler overskrift, tekst, kilde eller kildedato. Hver sektion skal have både kilde og dato.` });
  }
  let prevStatus: string | null = null;
  if (id) {
    const { data } = await sb.from('market_reports').select('status').eq('id', id).maybeSingle();
    prevStatus = data?.status ?? null;
  }
  const row: Record<string, unknown> = {
    title, region: str(fd.get('region')), member_id: str(fd.get('member_id')),
    period_start: ps, period_end: pe, sections, status: wantPublish ? 'published' : 'draft',
  };
  if (wantPublish && prevStatus !== 'published') row.published_at = new Date().toISOString();
  if (!wantPublish) row.published_at = null;
  if (id) {
    const { error } = await sb.from('market_reports').update(row).eq('id', id);
    if (error) done(P, { err: dbErr(error) });
    await logAudit(s.userId, 'market_report.update', 'market_reports', id, { title, status: row.status, sections: sections.length });
  } else {
    const { data, error } = await sb.from('market_reports').insert(row).select('id').single();
    if (error || !data) done(P, { err: dbErr(error ?? { message: 'ukendt' }) });
    await logAudit(s.userId, 'market_report.create', 'market_reports', data.id, { title, status: row.status, sections: sections.length });
  }
  done(P, { ok: wantPublish ? 'Rapport gemt og publiceret.' : 'Rapport gemt som kladde.' });
}

export async function deleteReport(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) done(P, { err: 'Mangler id.' });
  const { error } = await sb.from('market_reports').delete().eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'market_report.delete', 'market_reports', id);
  done(P, { ok: 'Rapport slettet.' });
}

export async function saveArticle(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const slug = str(fd.get('slug'));
  const category = str(fd.get('category'));
  const title = str(fd.get('title'));
  const publish = fd.get('is_published') === 'on';
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) done(P, { err: 'Slug skal bestå af små bogstaver (a-z), tal og bindestreger, fx "nyt-koekken".' });
  if (!category || !title) done(P, { err: 'Kategori og titel skal udfyldes.' });
  const lowRaw = str(fd.get('cost_low')), highRaw = str(fd.get('cost_high'));
  const low = toOre(lowRaw), high = toOre(highRaw);
  if ((lowRaw && low == null) || (highRaw && high == null)) done(P, { err: 'Prisintervallet indeholder et ugyldigt beløb.' });
  if (low != null && high != null && low > high) done(P, { err: 'Laveste pris kan ikke være højere end højeste pris.' });
  const source = str(fd.get('estimate_source'));
  if (publish && (low != null || high != null) && !source) {
    done(P, { err: 'Et prisinterval må kun publiceres sammen med en kilde (estimate_source). Angiv kilden eller fjern prisintervallet.' });
  }
  let wasPublished = false;
  if (id) {
    const { data } = await sb.from('inspiration_articles').select('is_published').eq('id', id).maybeSingle();
    wasPublished = Boolean(data?.is_published);
  }
  const row: Record<string, unknown> = {
    slug, category, title, summary: str(fd.get('summary')), body: str(fd.get('body')),
    cost_estimate_low: low, cost_estimate_high: high, value_effect_note: str(fd.get('value_effect_note')),
    estimate_source: source, is_published: publish,
  };
  if (publish && !wasPublished) row.published_at = new Date().toISOString();
  if (!publish) row.published_at = null;
  if (id) {
    const { error } = await sb.from('inspiration_articles').update(row).eq('id', id);
    if (error) done(P, { err: error.code === '23505' ? 'Sluggen er allerede i brug.' : dbErr(error) });
    await logAudit(s.userId, 'inspiration.update', 'inspiration_articles', id, { slug, title, is_published: publish, cost_low: low, cost_high: high, estimate_source: source });
  } else {
    const { data, error } = await sb.from('inspiration_articles').insert(row).select('id').single();
    if (error || !data) done(P, { err: error?.code === '23505' ? 'Sluggen er allerede i brug.' : dbErr(error ?? { message: 'ukendt' }) });
    await logAudit(s.userId, 'inspiration.create', 'inspiration_articles', data.id, { slug, title, is_published: publish, cost_low: low, cost_high: high, estimate_source: source });
  }
  done(P, { ok: 'Artikel gemt.' });
}

export async function deleteArticle(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) done(P, { err: 'Mangler id.' });
  const { error } = await sb.from('inspiration_articles').delete().eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'inspiration.delete', 'inspiration_articles', id);
  done(P, { ok: 'Artikel slettet.' });
}

export async function setContactHandled(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const handled = str(fd.get('handled')) === 'true';
  if (!id) done(P, { err: 'Mangler id.' });
  const { error } = await sb.from('contact_requests').update({ handled }).eq('id', id);
  if (error) done(P, { err: dbErr(error) });
  await logAudit(s.userId, 'contact_request.handled', 'contact_requests', id, { handled });
  done(P);
}

export async function broadcastNotification(fd: FormData) {
  const s = await requireStaff();
  const sb = await supabaseServer();
  const kind = str(fd.get('kind'));
  const title = str(fd.get('title'));
  const body = str(fd.get('body'));
  if (!kind || !title) done(P, { err: 'Type og titel skal udfyldes.' });
  if (fd.get('confirm') !== 'on') done(P, { err: 'Bekræft, at beskeden skal sendes til alle aktive medlemmer.' });
  const { data: members, error } = await sb.from('members').select('id').eq('status', 'active');
  if (error) done(P, { err: dbErr(error) });
  const ids = (members ?? []).map((m: { id: string }) => m.id);
  if (ids.length === 0) done(P, { err: 'Der er ingen aktive medlemmer at sende til.' });
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500).map((member_id: string) => ({ member_id, kind, title, body }));
    const { error: ie } = await sb.from('notifications').insert(chunk);
    if (ie) {
      await logAudit(s.userId, 'notification.broadcast_failed', 'notifications', undefined, { kind, title, sent_before_error: i, error: ie.message });
      done(P, { err: `Udsendelsen fejlede efter ${i} medlemmer: ${ie.message}` });
    }
  }
  await logAudit(s.userId, 'notification.broadcast', 'notifications', undefined, { kind, title, recipients: ids.length });
  done(P, { ok: `Notifikation sendt til ${ids.length} aktive medlemmer.` });
}
