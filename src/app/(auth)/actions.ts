'use server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { str } from '@/lib/format';

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/app');

export async function login(formData: FormData) {
  const email = str(formData.get('email')); const password = String(formData.get('password') ?? '');
  const next = safeNext(str(formData.get('next')));
  if (!email || !password) redirect(`/login?fejl=1`);
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?fejl=1&next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signup(formData: FormData) {
  const email = str(formData.get('email')); const password = String(formData.get('password') ?? '');
  const full_name = str(formData.get('full_name')); const phone = str(formData.get('phone'));
  const plan = str(formData.get('plan'));
  if (!email || password.length < 10 || !full_name) redirect('/opret?fejl=felter');
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { full_name, phone }, emailRedirectTo: `${env.siteUrl}/auth/callback?next=/opret/onboarding${plan ? `&plan=${plan}` : ''}` },
  });
  if (error) redirect(`/opret?fejl=${encodeURIComponent(error.message.includes('registered') ? 'findes' : 'fejl')}`);
  if (data.session) redirect(`/opret/onboarding${plan ? `?plan=${plan}` : ''}`);
  redirect('/opret/bekraeft');
}
