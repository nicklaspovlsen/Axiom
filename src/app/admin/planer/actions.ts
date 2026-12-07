'use server';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toNum, toOre } from '@/lib/format';
import { done, dbErr } from '../_shared';

const P = '/admin/planer';

export async function savePlan(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  const name = str(fd.get('name'));
  if (!name) done(P, { err: 'Navn skal udfyldes.' });
  const priceRaw = str(fd.get('price'));
  const price = toOre(priceRaw);
  if (price == null || price < 0) done(P, { err: 'Prisen skal være et beløb på 0 kr. eller mere.' });
  const interval = str(fd.get('billing_interval'));
  if (interval !== 'month' && interval !== 'year') done(P, { err: 'Vælg betalingsinterval.' });
  const trial = toNum(fd.get('trial_days')) ?? 0;
  const sort = toNum(fd.get('sort_order')) ?? 0;
  if (!Number.isInteger(trial) || trial < 0) done(P, { err: 'Prøveperiode skal være et helt antal dage (0 eller mere).' });
  if (!Number.isInteger(sort)) done(P, { err: 'Sortering skal være et helt tal.' });
  const features = String(fd.get('features') ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const row = {
    name, description: str(fd.get('description')), price_amount: price, billing_interval: interval,
    trial_days: trial, features, stripe_price_id: str(fd.get('stripe_price_id')),
    is_active: fd.get('is_active') === 'on', is_public: fd.get('is_public') === 'on', sort_order: sort,
  };
  if (id) {
    const { data: before } = await sb.from('membership_plans').select('price_amount, billing_interval, stripe_price_id, is_active, is_public').eq('id', id).maybeSingle();
    const { error } = await sb.from('membership_plans').update(row).eq('id', id);
    if (error) done(P, { err: dbErr(error) });
    const details: Record<string, unknown> = { name, is_active: row.is_active, is_public: row.is_public };
    if (before && before.price_amount !== price) details.price_change = { old_ore: before.price_amount, new_ore: price };
    if (before && before.billing_interval !== interval) details.interval_change = { old: before.billing_interval, new: interval };
    if (before && before.stripe_price_id !== row.stripe_price_id) details.stripe_price_id_change = { old: before.stripe_price_id, new: row.stripe_price_id };
    await logAudit(s.userId, before && before.price_amount !== price ? 'plan.price_change' : 'plan.update', 'membership_plans', id, details);
  } else {
    const { data, error } = await sb.from('membership_plans').insert(row).select('id').single();
    if (error || !data) done(P, { err: dbErr(error ?? { message: 'ukendt' }) });
    await logAudit(s.userId, 'plan.create', 'membership_plans', data.id, { name, price_ore: price, billing_interval: interval });
  }
  done(P, { ok: 'Plan gemt.' });
}

export async function deletePlan(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) done(P, { err: 'Mangler id.' });
  const { error } = await sb.from('membership_plans').delete().eq('id', id);
  if (error) {
    done(P, { err: error.code === '23503' ? 'Planen bruges af abonnementer og kan ikke slettes. Deaktivér den i stedet.' : dbErr(error) });
  }
  await logAudit(s.userId, 'plan.delete', 'membership_plans', id);
  done(P, { ok: 'Plan slettet.' });
}
