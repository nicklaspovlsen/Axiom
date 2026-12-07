'use server';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/loyalitet';

async function upsertSetting(userId: string, key: string, value: unknown) {
  const sb = await supabaseServer();
  const { data: before } = await sb.from('admin_settings').select('value').eq('key', key).maybeSingle();
  const { error } = await sb.from('admin_settings').upsert({ key, value, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) done(P, { err: dbErr(error) });
  await logAudit(userId, 'setting.update', 'admin_settings', key, { old: before?.value ?? null, new: value });
}

export async function saveLoyalty(fd: FormData) {
  const s = await requireAdmin();
  const m = fd.getAll('t_months'), d = fd.getAll('t_discount'), l = fd.getAll('t_label');
  const tiers: { months: number; discount_percent: number; label: string }[] = [];
  for (let i = 0; i < m.length; i++) {
    const ms = String(m[i] ?? '').trim(), ds = String(d[i] ?? '').trim().replace(',', '.'), label = String(l[i] ?? '').trim();
    if (!ms && !ds && !label) continue;
    const months = Number(ms), disc = Number(ds);
    if (!ms || !Number.isInteger(months) || months <= 0) done(P, { err: `Trin ${tiers.length + 1}: antal måneder skal være et helt tal over 0.` });
    if (!ds || !Number.isFinite(disc) || disc < 0 || disc > 100) done(P, { err: `Trin ${tiers.length + 1}: rabat skal være mellem 0 og 100 procent.` });
    if (!label) done(P, { err: `Trin ${tiers.length + 1}: angiv en betegnelse.` });
    tiers.push({ months, discount_percent: disc, label });
  }
  tiers.sort((a, b) => a.months - b.months);
  const configured = fd.get('configured') === 'on';
  if (configured && tiers.length === 0) done(P, { err: 'Modellen kan ikke markeres som konfigureret uden mindst ét trin.' });
  await upsertSetting(s.userId, 'loyalty.model', { configured, tiers });
  done(P, { ok: 'Loyalitetsmodel gemt.' });
}

export async function saveSaleTerms(fd: FormData) {
  const s = await requireAdmin();
  const text = str(fd.get('text')) ?? '';
  const approved = fd.get('approved') === 'on';
  if (approved && !text) done(P, { err: 'Vilkårene kan ikke godkendes uden tekst.' });
  await upsertSetting(s.userId, 'sale.terms', { approved, text });
  done(P, { ok: 'Salgsvilkår gemt.' });
}
