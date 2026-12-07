import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { supabaseConfigured } from '@/lib/env';

export default async function PublicShell({ children }: { children: React.ReactNode }) {
  const session = supabaseConfigured() ? await getSession().catch(() => null) : null;
  return (
    <>
      <a className="skip" href="#main">Gå til indhold</a>
      <header className="site-header">
        <div className="wrap">
          <Link className="logo" href="/" aria-label="AXIOM forside"><b>AXIOM</b><span>Home Wealth Management</span></Link>
          <nav className="nav" aria-label="Hovedmenu">
            <Link href="/medlemskab">Medlemskab</Link>
            <Link href="/#ai">AXIOM AI</Link>
            <Link href="/#living">AXIOM Living</Link>
            <Link href="/#faq">Spørgsmål</Link>
            <Link href="/kontakt">Kontakt</Link>
          </nav>
          <div className="header-cta">
            {session ? <Link className="btn" href="/app">Mit AXIOM ↗</Link> : (
              <>
                <Link className="link-quiet" href="/login">Mit AXIOM</Link>
                <Link className="btn" href="/opret">Bliv medlem ↗</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-grid">
            <div>
              <div className="logo"><b style={{ color: '#fff' }}>AXIOM</b><span>Home Wealth Management</span></div>
              <p style={{ marginTop: 18 }}>Din bolig. Din formue. Din fremtid.</p>
            </div>
            <div><h4>Platform</h4><ul>
              <li><Link href="/medlemskab">Medlemskab</Link></li>
              <li><Link href="/#ai">AXIOM AI</Link></li>
              <li><Link href="/#living">AXIOM Living</Link></li></ul></div>
            <div><h4>Juridisk</h4><ul>
              <li><Link href="/juridisk/medlemsbetingelser">Medlemsbetingelser</Link></li>
              <li><Link href="/juridisk/privatlivspolitik">Privatlivspolitik</Link></li>
              <li><Link href="/juridisk/cookiepolitik">Cookiepolitik</Link></li>
              <li><Link href="/juridisk/handelsbetingelser">Handelsbetingelser</Link></li>
              <li><Link href="/juridisk/partneroplysninger">Partneroplysninger</Link></li>
              <li><Link href="/juridisk/automatiserede-estimater">Automatiserede estimater</Link></li></ul></div>
            <div><h4>AXIOM</h4><ul>
              <li><Link href="/kontakt">Kontakt</Link></li>
              <li><Link href="/login">Log ind</Link></li></ul></div>
          </div>
          <div className="legal">© {new Date().getFullYear()} AXIOM. AXIOM yder ikke selv reguleret finansiel eller forsikringsmæssig rådgivning. Det varetages af autoriserede samarbejdspartnere. Automatiske vurderinger er estimater, ikke en vurdering fra en ejendomsmægler.</div>
        </div>
      </footer>
    </>
  );
}
