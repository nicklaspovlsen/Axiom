import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import { signup, magicLink } from '../actions';

export const metadata = { title: 'Bliv medlem' };

export default async function Opret({ searchParams }: { searchParams: Promise<{ fejl?: string; detalje?: string; plan?: string; adresse?: string; aid?: string; hn?: string }> }) {
  const sp = await searchParams;
  const msg = sp.fejl === 'felter' ? 'Udfyld navn, e-mail og en adgangskode på mindst 10 tegn.'
    : sp.fejl === 'findes' ? 'Der findes allerede en bruger med den e-mail. Prøv at logge ind.'
    : sp.fejl === 'rate' ? 'Der er sendt for mange e-mails på kort tid. Vent lidt og prøv igen.'
    : sp.fejl ? `Oprettelsen mislykkedes${sp.detalje ? `: ${sp.detalje}` : ''}. Prøv igen.` : null;
  return (
    <PublicShell>
      <div className="auth-box">
        <h1>Bliv medlem</h1>
        <p className="muted">Du kan tilføje resten af dine oplysninger senere.</p>
        {msg && <div className="err" role="alert">{msg}</div>}
        {sp.adresse && <div className="ok">Din adresse er med: {sp.adresse}</div>}
        {(() => { const hid = (<>{sp.plan && <input type="hidden" name="plan" value={sp.plan} />}{sp.adresse && <><input type="hidden" name="adresse" value={sp.adresse} /><input type="hidden" name="aid" value={sp.aid ?? ''} /><input type="hidden" name="hn" value={sp.hn ?? ''} /></>}</>); return (
          <form action={magicLink}>
            {hid}
            <label className="fld">E-mail<input name="email" type="email" autoComplete="email" required /></label>
            <button className="btn" type="submit">Send mig et link</button>
            <p className="muted" style={{ fontSize: 13 }}>Vi sender et link, der opretter dit medlemskab og logger dig ind. Ingen adgangskode.</p>
          </form>); })()}
        <details style={{ marginTop: 20 }}>
        <summary className="muted">Eller opret med adgangskode</summary>
        <form action={signup}>
          {sp.plan && <input type="hidden" name="plan" value={sp.plan} />}
          {sp.adresse && <><input type="hidden" name="adresse" value={sp.adresse} /><input type="hidden" name="aid" value={sp.aid ?? ''} /><input type="hidden" name="hn" value={sp.hn ?? ''} /></>}
          <label className="fld">Navn<input name="full_name" autoComplete="name" required /></label>
          <label className="fld">E-mail<input name="email" type="email" autoComplete="email" required /></label>
          <label className="fld">Telefonnummer <small>Valgfrit</small><input name="phone" type="tel" autoComplete="tel" /></label>
          <label className="fld">Adgangskode <small>Mindst 10 tegn</small><input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
          <button className="btn" type="submit">Fortsæt</button>
        </form>
        </details>
        <p style={{ marginTop: 24 }} className="muted">Har du allerede en bruger? <Link href="/login">Log ind</Link></p>
      </div>
    </PublicShell>
  );
}
