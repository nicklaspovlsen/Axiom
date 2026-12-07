import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { FlashMessage, readFlash } from '../_shared';
import { saveLegal, saveAi, saveAccess, saveContactEmail, setUserRole } from './actions';

export const dynamic = 'force-dynamic';

const DOCS: [string, string][] = [
  ['terms', 'Medlemsbetingelser'], ['privacy', 'Privatlivspolitik'], ['cookies', 'Cookiepolitik'],
  ['sales_terms', 'Salgsvilkår'], ['partners', 'Partnervilkår'], ['automated_estimates', 'Automatiske estimater'],
];
const ROLE_LABEL: Record<string, string> = { member: 'Medlem', advisor: 'Rådgiver', admin: 'Administrator' };

export default async function IndstillingerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireAdmin();
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();
  const [{ data: sRows }, { data: staff }] = await Promise.all([
    sb.from('admin_settings').select('key, value'),
    sb.from('profiles').select('id, full_name, role').in('role', ['admin', 'advisor']).order('role').order('full_name'),
  ]);
  const settings = new Map((sRows ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
  const legal = (settings.get('legal.status') ?? {}) as Record<string, string>;
  const aiEnabled = settings.get('ai.enabled') === true;
  const aiNote = typeof settings.get('ai.system_note') === 'string' ? (settings.get('ai.system_note') as string) : '';
  const requireSub = settings.get('access.require_active_subscription') === true;
  const contact = typeof settings.get('site.contact_email') === 'string' ? (settings.get('site.contact_email') as string) : '';

  return (
    <>
      <h1>Indstillinger</h1>
      <p className="sub">Alle ændringer logges. Se <Link href="/admin/loyalitet">Loyalitet</Link> for loyalitetsmodel og salgsvilkår.</p>
      <FlashMessage flash={flash} />

      <div className="panel">
        <h2>Juridiske dokumenter</h2>
        <p className="sub">Markér kun et dokument som godkendt, når den endelige tekst er juridisk gennemgået. Kladder må ikke præsenteres som gældende vilkår.</p>
        <form action={saveLegal}>
          <div className="grid3">
            {DOCS.map(([k, label]) => (
              <label className="fld" key={k}>{label}
                <select name={k} defaultValue={legal[k] === 'approved' ? 'approved' : 'draft'}>
                  <option value="draft">Kladde</option><option value="approved">Godkendt</option>
                </select>
              </label>
            ))}
          </div>
          <button className="btn small" type="submit">Gem status</button>
        </form>
      </div>

      <div className="panel">
        <h2>AXIOM AI</h2>
        <form action={saveAi}>
          <label className="check"><input type="checkbox" name="ai_enabled" defaultChecked={aiEnabled} /> AI-assistenten er slået til for medlemmer</label>
          <p className="sub">Selv når den er slået til, virker AI kun, hvis en udbyder og nøgle er sat under Integrationer.</p>
          <label className="fld">Ekstra instruktion til AI (systemnote)<textarea name="ai_system_note" rows={4} defaultValue={aiNote} /></label>
          <button className="btn small" type="submit">Gem AI-indstillinger</button>
        </form>
      </div>

      <div className="panel">
        <h2>Adgang</h2>
        <form action={saveAccess}>
          <label className="check"><input type="checkbox" name="require" defaultChecked={requireSub} /> Kræv aktivt abonnement (eller prøveperiode) for adgang til medlemsområdet</label>
          <p className="sub">Slået fra (standard): medlemmer med en konto kan bruge området uanset abonnementsstatus. Slået til: medlemmer uden aktivt eller prøvende abonnement mister adgangen til medlemsfunktionerne. Slå kun til, når betaling via Stripe er sat op og testet, ellers låses alle ude.</p>
          <button className="btn small" type="submit">Gem adgang</button>
        </form>
      </div>

      <div className="panel">
        <h2>Kontakt</h2>
        <form action={saveContactEmail}>
          <label className="fld">Kontakt-e-mail på hjemmesiden<input name="email" type="email" defaultValue={contact} required /></label>
          <button className="btn small" type="submit">Gem</button>
        </form>
      </div>

      <div className="panel">
        <h2>Roller</h2>
        <p className="sub">Find brugeren via e-mail og vælg rolle. Du kan ikke nedgradere dig selv. Kræver at SUPABASE_SERVICE_ROLE_KEY er sat.</p>
        <form action={setUserRole}>
          <div className="field-row">
            <label className="fld">E-mail<input name="email" type="email" required /></label>
            <label className="fld">Rolle
              <select name="role" defaultValue="member">
                {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <button className="btn small" type="submit">Sæt rolle</button>
        </form>
        <h3 style={{ marginTop: 24 }}>Nuværende personale</h3>
        <ul className="list">
          {(staff ?? []).map((u: { id: string; full_name: string | null; role: string }) => (
            <li key={u.id}><span>{u.full_name ?? 'Uden navn'}{u.id === session.userId ? ' (dig)' : ''}</span><span className={`tag ${u.role === 'admin' ? 'active' : ''}`}>{ROLE_LABEL[u.role] ?? u.role}</span></li>
          ))}
        </ul>
      </div>
    </>
  );
}
