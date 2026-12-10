import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export interface Session {
  userId: string;
  email: string;
  fullName: string | null;
  role: 'member' | 'advisor' | 'admin';
  memberId: string;
  status: string;
  onboardingCompleted: boolean;
}

// cache() deler resultatet inden for én forespørgsel, så layout og side ikke henter sessionen flere gange.
export const getSession = cache(async (): Promise<Session | null> => {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, { data: member }] = await Promise.all([
    sb.from('profiles').select('full_name, role').eq('id', user.id).single(),
    sb.from('members').select('id, status, onboarding_completed').eq('user_id', user.id).single(),
  ]);
  if (!profile || !member) return null;
  return {
    userId: user.id, email: user.email ?? '', fullName: profile.full_name, role: profile.role,
    memberId: member.id, status: member.status, onboardingCompleted: member.onboarding_completed,
  };
});

export async function requireMember(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  // Administratorer og rådgivere skal ikke igennem medlemsonboarding for at bruge platformen
  if (!s.onboardingCompleted && s.role === 'member') redirect('/opret/onboarding');
  return s;
}

export async function requireStaff(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  if (s.role !== 'admin' && s.role !== 'advisor') redirect('/app');
  return s;
}

export async function requireAdmin(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  if (s.role !== 'admin') redirect('/app');
  return s;
}
