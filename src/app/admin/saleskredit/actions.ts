'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str, toNum, toOre } from '@/lib/format';

export async function saveCreditModel(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const pct = toNum(fd.get('accrual_percent'));
  const cap = toOre(str(fd.get('cap_per_sale')));
  const value = {
    enabled: fd.get('enabled') === 'on',
    accrual_percent: pct != null && pct >= 0 && pct <= 100 ? pct : null,
    waiting_months: Math.max(0, Math.round(toNum(fd.get('waiting_months')) ?? 12)),
    cap_per_sale: cap,
    attribution_months: toNum(fd.get('attribution_months')),
    text: str(fd.get('text')) ?? '',
  };
  if (value.enabled && (value.accrual_percent == null || !value.text)) redirect('/admin/saleskredit?err=Angiv+optjeningsprocent+og+vilk%C3%A5rstekst+f%C3%B8r+modellen+aktiveres');
  await sb.from('admin_settings').upsert({ key: 'credit.model', value, description: 'Saleskredit-model', updated_by: s.userId, updated_at: new Date().toISOString() });
  await logAudit(s.userId, 'credit.model.save', 'admin_settings', 'credit.model', value).catch(() => {});
  revalidatePath('/admin/saleskredit');
  redirect('/admin/saleskredit?ok=1');
}

// Optjening for indeværende måned. Idempotent: én postering pr. medlem pr. måned.
export async function runAccrual() {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const { data: m } = await sb.from('admin_settings').select('value').eq('key', 'credit.model').maybeSingle();
  const v = (m?.value ?? {}) as { enabled?: boolean; accrual_percent?: number | null };
  if (!v.enabled || v.accrual_percent == null) redirect('/admin/saleskredit?err=Modellen+er+ikke+aktiv');
  const period = new Date(); period.setUTCDate(1);
  const p = period.toISOString().slice(0, 10);
  const { data: subs } = await sb.from('subscriptions').select('member_id, membership_plans(price_amount, billing_interval)').eq('status', 'active');
  let n = 0;
  for (const x of (subs ?? []) as unknown as { member_id: string; membership_plans: { price_amount: number; billing_interval: string } | null }[]) {
    const plan = x.membership_plans; if (!plan) continue;
    const monthly = plan.billing_interval === 'year' ? plan.price_amount / 12 : plan.price_amount;
    const amount = Math.round(monthly * (v.accrual_percent! / 100));
    if (amount <= 0) continue;
    const { error } = await sb.from('sale_credit_entries').insert({ member_id: x.member_id, kind: 'accrual', amount, period: p, note: `Optjening ${p.slice(0, 7)}`, created_by: s.userId });
    if (!error) n++;
  }
  await logAudit(s.userId, 'credit.accrual', 'sale_credit_entries', undefined, { period: p, created: n }).catch(() => {});
  revalidatePath('/admin/saleskredit');
  redirect(`/admin/saleskredit?ok=Optjening+oprettet+for+${n}+medlemmer`);
}

export async function useCredit(fd: FormData) {
  const s = await requireAdmin();
  const sb = await supabaseServer();
  const member_id = str(fd.get('member_id')); const amount = toOre(str(fd.get('amount'))); const sale_id = str(fd.get('sale_id'));
  if (!member_id || !amount || amount <= 0) redirect('/admin/saleskredit?err=Angiv+medlem+og+bel%C3%B8b');
  const { data: bal } = await sb.from('sale_credit_entries').select('amount').eq('member_id', member_id);
  const balance = (bal ?? []).reduce((a, r) => a + Number(r.amount), 0);
  const { data: m } = await sb.from('admin_settings').select('value').eq('key', 'credit.model').maybeSingle();
  const cap = (m?.value as { cap_per_sale?: number | null } | undefined)?.cap_per_sale ?? null;
  const use = Math.min(amount, balance, cap ?? Infinity);
  if (use <= 0) redirect('/admin/saleskredit?err=Ingen+kredit+at+bruge');
  await sb.from('sale_credit_entries').insert({ member_id, kind: 'use', amount: -use, sale_id, note: str(fd.get('note')) ?? 'Brugt ved salg', created_by: s.userId });
  await logAudit(s.userId, 'credit.use', 'sale_credit_entries', member_id, { amount: use, sale_id }).catch(() => {});
  revalidatePath('/admin/saleskredit');
  redirect('/admin/saleskredit?ok=Kredit+brugt');
}
