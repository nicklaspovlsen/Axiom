'use server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { getSession } from '@/lib/auth';
import { env } from '@/lib/env';
import { stripeClient } from '@/lib/stripe';
import { str, toNum, toOre } from '@/lib/format';

async function ctx() {
  const s = await getSession();
  if (!s) redirect('/login');
  return { s, sb: await supabaseServer() };
}
const go = (n: number) => redirect(`/opret/onboarding?trin=${n}`);

async function primaryProperty(sb: Awaited<ReturnType<typeof supabaseServer>>, memberId: string) {
  const { data } = await sb.from('properties').select('id').eq('member_id', memberId).eq('is_primary', true).limit(1).maybeSingle();
  return data?.id as string | undefined;
}

export async function step1(fd: FormData) {
  const { s, sb } = await ctx();
  if (fd.get('terms') !== 'on' || fd.get('privacy') !== 'on') redirect('/opret/onboarding?trin=1&fejl=samtykke');
  await sb.from('profiles').update({ full_name: str(fd.get('full_name')), phone: str(fd.get('phone')) }).eq('id', s.userId);
  const rows = [
    { member_id: s.memberId, kind: 'terms', granted: true },
    { member_id: s.memberId, kind: 'privacy', granted: true },
    { member_id: s.memberId, kind: 'marketing', granted: fd.get('marketing') === 'on' },
    { member_id: s.memberId, kind: 'ai_processing', granted: fd.get('ai') === 'on' },
  ];
  await sb.from('consents').insert(rows);
  await sb.from('members').update({ onboarding_step: 2 }).eq('id', s.memberId);
  go(2);
}

export async function step2(fd: FormData) {
  const { s, sb } = await ctx();
  const address = str(fd.get('address'));
  if (address) {
    const row = {
      member_id: s.memberId, address, address_id: str(fd.get('address_id')), postal_code: str(fd.get('postal_code')), city: str(fd.get('city')),
      property_type: str(fd.get('property_type')), area_m2: toNum(fd.get('area_m2')), rooms: toNum(fd.get('rooms')),
      purchase_date: str(fd.get('purchase_date')), purchase_price: toOre(str(fd.get('purchase_price'))),
      condition: str(fd.get('condition')),
      renovations: str(fd.get('renovations')) ? [{ note: str(fd.get('renovations')) }] : [],
      is_primary: true,
    };
    const existing = await primaryProperty(sb, s.memberId);
    if (existing) await sb.from('properties').update(row).eq('id', existing);
    else await sb.from('properties').insert(row);
  }
  await sb.from('members').update({ onboarding_step: 3 }).eq('id', s.memberId);
  go(3);
}

export async function step3(fd: FormData) {
  const { s, sb } = await ctx();
  const pid = await primaryProperty(sb, s.memberId);
  const lender = str(fd.get('lender')); const balance = toOre(str(fd.get('balance')));
  if (pid && (lender || balance != null)) {
    await sb.from('mortgage_loans').insert({
      property_id: pid, lender, lender_kind: str(fd.get('lender_kind')), loan_type: str(fd.get('loan_type')), balance,
      interest_rate: toNum(fd.get('interest_rate')), monthly_payment: toOre(str(fd.get('monthly_payment'))),
    });
  }
  await sb.from('members').update({ onboarding_step: 4 }).eq('id', s.memberId);
  go(4);
}

export async function step4(fd: FormData) {
  const { s, sb } = await ctx();
  const pid = await primaryProperty(sb, s.memberId);
  const insurer = str(fd.get('insurer'));
  if (pid && insurer) {
    await sb.from('insurance_policies').insert({
      property_id: pid, insurer, policy_type: str(fd.get('policy_type')), annual_premium: toOre(str(fd.get('annual_premium'))),
    });
  }
  await sb.from('members').update({ onboarding_step: 5 }).eq('id', s.memberId);
  go(5);
}

export async function step5(fd: FormData) {
  const { s, sb } = await ctx();
  const goals = fd.getAll('goals').map(String);
  await sb.from('members').update({ goals, onboarding_step: 6 }).eq('id', s.memberId);
  go(6);
}

export async function finish(fd: FormData) {
  const { s, sb } = await ctx();
  await sb.from('members').update({ onboarding_completed: true, onboarding_step: 6 }).eq('id', s.memberId);
  const planId = str(fd.get('plan_id'));
  if (fd.get('pay') === '1' && planId) {
    const stripe = stripeClient();
    const { data: plan } = await sb.from('membership_plans').select('stripe_price_id, trial_days').eq('id', planId).eq('is_active', true).maybeSingle();
    if (stripe && plan?.stripe_price_id) {
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
        customer_email: s.email,
        client_reference_id: s.memberId,
        allow_promotion_codes: true,
        subscription_data: { trial_period_days: plan.trial_days > 0 ? plan.trial_days : undefined, metadata: { member_id: s.memberId, plan_id: planId } },
        metadata: { member_id: s.memberId, plan_id: planId },
        success_url: `${env.siteUrl}/app?betaling=ok`,
        cancel_url: `${env.siteUrl}/app?betaling=afbrudt`,
      });
      if (session.url) redirect(session.url);
    }
  }
  redirect('/app');
}
