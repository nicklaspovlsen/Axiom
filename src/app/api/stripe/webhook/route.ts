import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { env } from '@/lib/env';
import { stripeClient } from '@/lib/stripe';
import { supabaseService } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const iso = (s?: number | null) => (s ? new Date(s * 1000).toISOString() : null);

export async function POST(req: Request) {
  const stripe = stripeClient();
  if (!stripe || !env.stripeWebhook) return NextResponse.json({ error: 'Stripe er ikke konfigureret' }, { status: 503 });
  const sig = req.headers.get('stripe-signature');
  const body = await req.text();
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(body, sig ?? '', env.stripeWebhook); }
  catch { return NextResponse.json({ error: 'Ugyldig signatur' }, { status: 400 }); }

  const db = supabaseService();

  async function syncSubscription(sub: Stripe.Subscription) {
    const memberId = sub.metadata?.member_id;
    if (!memberId) return;
    const status = (['trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete'].includes(sub.status) ? sub.status : 'incomplete');
    await db.from('subscriptions').upsert({
      member_id: memberId, plan_id: sub.metadata?.plan_id ?? null, status, stripe_subscription_id: sub.id,
      trial_end: iso(sub.trial_end), current_period_end: iso((sub as unknown as { current_period_end?: number }).current_period_end),
      started_at: iso(sub.start_date), canceled_at: iso(sub.canceled_at),
    }, { onConflict: 'stripe_subscription_id' });
    const active = status === 'active' || status === 'trialing';
    const { data: m } = await db.from('members').select('joined_at').eq('id', memberId).single();
    await db.from('members').update({
      status: active ? 'active' : status === 'canceled' ? 'canceled' : 'paused',
      joined_at: active ? (m?.joined_at ?? new Date().toISOString()) : m?.joined_at ?? null,
      canceled_at: status === 'canceled' ? new Date().toISOString() : null,
      stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
    }).eq('id', memberId);
  }

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(event.data.object as Stripe.Subscription);
      break;
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const inv = event.data.object as Stripe.Invoice & { subscription?: string | null };
      const subId = typeof inv.subscription === 'string' ? inv.subscription : null;
      const { data: sub } = subId ? await db.from('subscriptions').select('id, member_id').eq('stripe_subscription_id', subId).maybeSingle() : { data: null };
      if (sub) {
        await db.from('payments').upsert({
          member_id: sub.member_id, subscription_id: sub.id, amount: inv.amount_paid || inv.amount_due, currency: (inv.currency ?? 'dkk').toUpperCase(),
          status: event.type === 'invoice.paid' ? 'succeeded' : 'failed', stripe_invoice_id: inv.id,
          paid_at: event.type === 'invoice.paid' ? new Date().toISOString() : null,
        }, { onConflict: 'stripe_invoice_id' });
      }
      break;
    }
    default: break;
  }
  return NextResponse.json({ received: true });
}
