import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getSetting } from '@/lib/settings';
import { integrationStatuses } from '@/lib/env';
import { SHARE_FIELDS } from '@/lib/referrals';
import { dkDate } from '@/lib/format';
import { saveProfile, savePreferences, revokeConsent, deleteAccount } from './actions';

export const dynamic = 'force-dynamic';

const KIND_LABEL: Record<string, string> = {
  new_transactions: 'Nye handler i dit område', value_change: 'Ændring i boligens værdi', rate_change: 'Renteændringer',
  new_savings: 'Nye besparelsesmuligheder', partner_benefits: 'Partnerfordele', market_report: 'Nye markedsrapporter',
  benefit_change: 'Ændringer i dine fordele', sale_update: 'Opdateringer i salgssag', review_due: 'Gennemgang forfalder',
};
const CONSENT_LABEL: Record<string, string> = {
  terms: 'Vilkår', privacy: 'Privatlivspolitik', marketing: 'Markedsføring', ai_processing: 'AI-behandling',
  partner_sharing: 'Deling med partner', document_analysis: 'Dokumentanalyse',
};
const fieldLabel = new Map(SHARE_FIELDS);

export default async function IndstillingerPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();

  const [{ data: profile }, kinds, { data: prefRow }, { data: consents }, { data: props }, { count: docs }, { count: convs }] = await Promise.all([
    sb.from('profiles').select('full_name, phone').eq('id', s.userId).maybeSingle(),
    getSetting<string[]>('notifications.kinds', []),
    sb.from('notification_preferences').select('prefs').eq('member_id', s.memberId).maybeSingle(),
    sb.from('consents').select('id, kind, partner_id, granted, shared_fields, granted_at, revoked_at').eq('member_id', s.memberId).order('granted_at', { ascending: false }),
    sb.from('properties').select('id').eq('member_id', s.memberId),
    sb.from('documents').select('id', { count: 'exact', head: true }).eq('member_id', s.memberId),
    sb.from('ai_conversations').select('id', { count: 'exact', head: true }).eq('member_id', s.memberId),
  ]);
  const propIds = (props ?? []).map((p) => p.id);
  const [{ count: loans }, { count: policies }] = propIds.length
    ? await Promise.all([
        sb.from('mortgage_loans').select('id', { count: 'exact', head: true }).in('property_id', propIds),
        sb.from('insurance_policies').select('id', { count: 'exact', head: true }).in('property_id', propIds),
      ])
    : [{ count: 0 }, { count: 0 }];

  const partnerIds = [...new Set((consents ?? []).map((c) => c.partner_id).filter((x): x is string => !!x))];
  const { data: partners } = partnerIds.length ? await sb.from('partners').select('id, name').in('id', partnerIds) : { data: [] as { id: string; name: string }[] };
  const partnerName = new Map((partners ?? []).map((p) => [p.id, p.name]));

  const prefs = (prefRow?.prefs ?? {}) as Record<string, { dashboard?: boolean; email?: boolean; push?: boolean }>;
  const emailActive = integrationStatuses().find((i) => i.key === 'email')?.state === 'active';

  const counts: [string, number][] = [
    ['Boliger', (props ?? []).length], ['Dokumenter', docs ?? 0], ['Lån', loans ?? 0], ['Forsikringspolicer', policies ?? 0],
    ['AI-samtaler', convs ?? 0], ['Samtykker', (consents ?? []).length],
  ];

  return (
    <>
      <h1>Indstillinger</h1>
      <p className="sub">Din profil, notifikationer, samtykker og dine data.</p>
      {sp.ok && <div className="ok">Ændringerne er gemt.</div>}
      {sp.err && <div className="err">{sp.err}</div>}

      <div className="panel">
        <h2>Profil</h2>
        <form action={saveProfile}>
          <div className="field-row">
            <label className="fld">Navn<input name="full_name" defaultValue={profile?.full_name ?? ''} maxLength={200} /></label>
            <label className="fld">Telefon<input name="phone" type="tel" defaultValue={profile?.phone ?? ''} maxLength={40} /></label>
          </div>
          <p className="sub">E-mail: {s.email}</p>
          <button className="btn small" type="submit">Gem profil</button>
        </form>
      </div>

      <div className="panel">
        <h2>Notifikationer</h2>
        {kinds.length === 0 ? (
          <div className="empty"><b>Ingen notifikationstyper</b>Der er ikke indstillet nogen notifikationstyper.</div>
        ) : (
          <form action={savePreferences}>
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Type</th><th>Dashboard</th>
                    <th>E-mail {!emailActive && <span className="tag pending">afventer opsætning</span>}</th>
                    <th>Push <span className="tag off">ikke bygget</span></th>
                  </tr>
                </thead>
                <tbody>
                  {kinds.map((k) => (
                    <tr key={k}>
                      <td>{KIND_LABEL[k] ?? k}</td>
                      <td><input type="checkbox" name={`${k}__dashboard`} defaultChecked={prefs[k]?.dashboard ?? true} aria-label={`${KIND_LABEL[k] ?? k}, dashboard`} /></td>
                      <td><input type="checkbox" name={`${k}__email`} defaultChecked={prefs[k]?.email ?? false} aria-label={`${KIND_LABEL[k] ?? k}, e-mail`} /></td>
                      <td><input type="checkbox" disabled defaultChecked={Boolean(prefs[k]?.push)} aria-label={`${KIND_LABEL[k] ?? k}, push`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!emailActive && <p className="sub" style={{ marginTop: 12 }}>E-mailudsendelse er endnu ikke sat op. Dit valg gemmes, men der sendes ingen e-mails, før det er klar.</p>}
            <button className="btn small" type="submit">Gem præferencer</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Samtykker</h2>
        {(consents ?? []).length === 0 ? (
          <div className="empty"><b>Ingen samtykker</b>Der er ikke registreret samtykker på din konto.</div>
        ) : (
          <ul className="list">
            {(consents ?? []).map((c) => {
              const active = c.granted && !c.revoked_at;
              const fields = Array.isArray(c.shared_fields) ? (c.shared_fields as string[]) : [];
              return (
                <li key={c.id}>
                  <div>
                    <b>{CONSENT_LABEL[c.kind] ?? c.kind}</b> <span className={`tag ${active ? 'active' : 'off'}`}>{active ? 'Gældende' : 'Tilbagekaldt'}</span>
                    {c.kind === 'partner_sharing' && (
                      <>
                        <br />Delt med: {c.partner_id ? partnerName.get(c.partner_id) ?? 'Partner (ikke længere aktiv)' : 'Partner fjernet'}
                        <br /><small className="muted">Delte oplysninger: {fields.length ? fields.map((f) => fieldLabel.get(f) ?? f).join(', ') : 'ingen'}</small>
                      </>
                    )}
                    <br /><small className="muted">Givet {dkDate(c.granted_at)}{c.revoked_at ? ` · tilbagekaldt ${dkDate(c.revoked_at)}` : ''}</small>
                  </div>
                  {active && <form action={revokeConsent}><input type="hidden" name="id" value={c.id} /><button className="btn ghost small" type="submit">Tilbagekald</button></form>}
                </li>
              );
            })}
          </ul>
        )}
        <p className="sub" style={{ marginBottom: 0 }}>Tilbagekaldelse gælder fremover. Oplysninger, der allerede er delt, kan ikke trækkes tilbage fra en partner af AXIOM.</p>
      </div>

      <div className="panel">
        <h2>Hvilke oplysninger AXIOM opbevarer</h2>
        <div className="grid3">
          {counts.map(([l, n]) => <div className="metric" key={l}><span>{l}</span><b>{n}</b></div>)}
        </div>
      </div>

      <div className="panel">
        <h2>Eksportér dine data</h2>
        <p>Download en JSON-fil med alle oplysninger, vi har registreret om dig.</p>
        <a className="btn ghost small" href="/api/export" download>Download mine data</a>
      </div>

      <div className="panel">
        <h2>Slet din konto</h2>
        <p>Sletning fjerner din konto, dine boliger, dokumenter, filer, AI-samtaler og samtykker permanent, og det kan ikke fortrydes. Betalingsoplysninger kan være underlagt bogføringsregler og kan derfor være pålagt opbevaring i en lovbestemt periode. Et eventuelt abonnement skal også opsiges.</p>
        <form action={deleteAccount}>
          <label className="fld">Skriv SLET for at bekræfte
            <input name="confirm" required autoComplete="off" pattern="SLET" title="Skriv SLET med store bogstaver" />
          </label>
          <button className="btn danger small" type="submit">Slet min konto permanent</button>
        </form>
      </div>
    </>
  );
}
