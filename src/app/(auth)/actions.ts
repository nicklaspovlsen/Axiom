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

const pendingAddress = (fd: FormData) => {
  const text = str(fd.get('adresse')); if (!text) return undefined;
  return { text: text.slice(0, 200), id: str(fd.get('aid'))?.slice(0, 60) ?? null, husnummer: str(fd.get('hn'))?.slice(0, 60) ?? null };
};

// Uden adgangskode: e-mail med et link, der både opretter og logger ind.
export async function magicLink(formData: FormData) {
  const email = str(formData.get('email'));
  const plan = str(formData.get('plan'));
  const next = safeNext(str(formData.get('next')));
  const isLogin = formData.get('mode') === 'login';
  if (!email) redirect(isLogin ? '/login?fejl=email' : '/opret?fejl=felter');
  const pending_address = pendingAddress(formData);
  const sb = await supabaseServer();
  const target = isLogin ? next : `/opret/onboarding${plan ? `?plan=${plan}` : ''}`;
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: !isLogin, data: pending_address ? { pending_address } : undefined, emailRedirectTo: `${env.siteUrl}/auth/callback?next=${encodeURIComponent(target)}` },
  });
  if (error) {
    console.error('magicLink', error.status, error.code, error.message);
    const rate = error.code === 'over_email_send_rate_limit' || /rate limit/i.test(error.message);
    redirect(isLogin ? `/login?fejl=${rate ? 'rate' : 'link'}` : `/opret?fejl=${rate ? 'rate' : 'fejl'}&detalje=${encodeURIComponent(error.message.slice(0, 140))}`);
  }
  redirect('/opret/bekraeft');
}

export async function signup(formData: FormData) {
  const email = str(formData.get('email')); const password = String(formData.get('password') ?? '');
  const full_name = str(formData.get('full_name')); const phone = str(formData.get('phone'));
  const plan = str(formData.get('plan'));
  if (!email || password.length < 10 || !full_name) redirect('/opret?fejl=felter');
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { full_name, phone, pending_address: pendingAddress(formData) }, emailRedirectTo: `${env.siteUrl}/auth/callback?next=/opret/onboarding${plan ? `&plan=${plan}` : ''}` },
  });
  if (error) {
    console.error('signup', error.status, error.code, error.message);
    const rate = error.code === 'over_email_send_rate_limit' || /rate limit/i.test(error.message);
    redirect(`/opret?fejl=${rate ? 'rate' : error.message.includes('registered') ? 'findes' : 'fejl'}&detalje=${encodeURIComponent(error.message.slice(0, 140))}`);
  }
  if (data.session) redirect(`/opret/onboarding${plan ? `?plan=${plan}` : ''}`);
  redirect('/opret/bekraeft');
}
