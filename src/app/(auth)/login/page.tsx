import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import { login } from '../actions';

export const metadata = { title: 'Log ind' };

export default async function Login({ searchParams }: { searchParams: Promise<{ fejl?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <PublicShell>
      <div className="auth-box">
        <h1>Log ind</h1>
        {sp.fejl && <div className="err" role="alert">E-mail eller adgangskode er forkert.</div>}
        <form action={login}>
          <input type="hidden" name="next" value={sp.next ?? '/app'} />
          <label className="fld">E-mail<input name="email" type="email" autoComplete="username" required /></label>
          <label className="fld">Adgangskode<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn" type="submit">Log ind</button>
        </form>
        <p style={{ marginTop: 24 }} className="muted">Ikke medlem endnu? <Link href="/opret">Opret dit medlemskab</Link></p>
      </div>
    </PublicShell>
  );
}
