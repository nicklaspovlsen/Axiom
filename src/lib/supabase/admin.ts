import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

// Service-role-klient. Kun til serverkode (webhooks, systemopgaver). Aldrig til browseren.
export function supabaseService() {
  if (!env.supabaseService) throw new Error('SUPABASE_SERVICE_ROLE_KEY mangler');
  return createClient(env.supabaseUrl, env.supabaseService, { auth: { persistSession: false } });
}
