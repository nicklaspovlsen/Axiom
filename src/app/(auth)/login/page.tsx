import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import { login, magicLink } from '../actions';

export const metadata = { title: 'Log ind' };

export default async function Login({ searchParams }: { searchParams: Promise<{ fejl?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <PublicShell>
      <div className="auth-box">
        <h1>Log ind</h1>
        {sp.fejl && <div className="err" role="alert">E-mail eller adgangskode er forkert.</div>}
        {sp.fejl === 'rate' && <div className="err" role="alert">Der er sendt for mange e-mails på kort tid. Vent lidt, eller log ind med adgangskode.</div>}
        {sp.fejl === 'link' && <div className="err" role="alert">Vi kunne ikke sende et link. Tjek e-mailen, eller brug adgangskode.</div>}
        <form action={magicLink}>
          <input type="hidden" name="mode" value="login" />
          <input type="hidden" name="next" value={sp.next ?? '/app'} />
          <label className="fld">E-mail<input name="email" type="email" autoComplete="username" required /></label>
          <button className="btn" type="submit">Send mig et login-link</button>
        </form>
        <details style={{ marginTop: 20 }} open={Boolean(sp.fejl && sp.fejl !== 'link' && sp.fejl !== 'rate')}>
        <summary className="muted">Eller log ind med adgangskode</summary>
        <form action={login}>
          <input type="hidden" name="next" value={sp.next ?? '/app'} />
          <label className="fld">E-mail<input name="email" type="email" autoComplete="username" required /></label>
          <label className="fld">Adgangskode<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn" type="submit">Log ind</button>
        </form>
        </details>
        <p style={{ marginTop: 24 }} className="muted">Ikke medlem endnu? <Link href="/opret">Opret dit medlemskab</Link></p>
      </div>
    </PublicShell>
  );
}
