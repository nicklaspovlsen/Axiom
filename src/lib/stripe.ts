import 'server-only';
import Stripe from 'stripe';
import { env } from '@/lib/env';

export function stripeClient() {
  if (!env.stripeSecret) return null;
  return new Stripe(env.stripeSecret);
}
