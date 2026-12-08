import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { integrationStatuses, type IntegrationState } from '@/lib/env';
import { CONNECTOR_TYPES, partnerLink, type PartnerLike } from '@/lib/connectors';
import { FlashMessage, readFlash } from '../_shared';
import { saveDataSource } from './actions';

export const dynamic = 'force-dynamic';

interface Row { key: string; name: string; data_source: string | null; capabilities: string | null; last_sync_at: string | null; last_error: string | null }

const BADGE: Record<IntegrationState, { cls: string; label: string }> = {
  active: { cls: 'active', label: 'Aktiv' },
  pending_config: { cls: 'pending', label: 'Afventer konfiguration' },
  not_built: { cls: 'off', label: 'Ikke bygget' },
};

export default async function IntegrationerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();
  const { data } = await sb.from('integrations').select('*').order('name');
  const rows = (data ?? []) as Row[];
  const { data: pr } = await sb.from('partners').select('id, name, category, status, integration_mode, webhook_url, env_prefix');
  const partners = (pr ?? []) as (PartnerLike & { status: string })[];
  const statuses = integrationStatuses();
  const byKey = new Map(statuses.map((s) => [s.key, s]));
  const dbKeys = new Set(rows.map((r) => r.key));
  const extra = statuses.filter((s) => !dbKeys.has(s.key));

  return (
    <>
      <h1>Integrationer</h1>
      <p className="sub">Status udledes af, hvilke miljøvariabler der faktisk er sat, og hvad der faktisk er bygget i koden. Hemmeligheder vises aldrig.</p>
      <FlashMessage flash={flash} />
      <div className="panel">
        {rows.length === 0 ? (
          <div className="empty"><b>Ingen integrationer i databasen</b>Tabellen integrations er tom.</div>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Integration</th><th>Status</th><th>Datakilde</th><th>Funktioner</th><th>Seneste synk</th><th>Seneste fejl</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const st = byKey.get(r.key);
                  const state: IntegrationState = st?.state ?? 'not_built';
                  const b = BADGE[state];
                  return (
                    <tr key={r.key}>
                      <td><b>{r.name}</b><br /><small className="muted">{r.key}</small></td>
                      <td>
                        <span className={`tag ${b.cls}`}>{b.label}</span>
                        {state !== 'active' && st && st.missing.length > 0 && (
                          <div style={{ marginTop: 6, fontSize: '.85rem' }} className="muted">
                            {state === 'pending_config' ? 'Mangler: ' : 'Kræver: '}
                            {st.missing.map((m) => <code key={m} style={{ marginRight: 6 }}>{m}</code>)}
                          </div>
                        )}
                        {st?.note && <div style={{ marginTop: 6, fontSize: '.85rem' }} className="muted">{st.note}</div>}
                        {!st && <div style={{ marginTop: 6, fontSize: '.85rem' }} className="muted">Ingen kodeunderstøttelse registreret.</div>}
                      </td>
                      <td>
                        <form action={saveDataSource} className="row-actions">
                          <input type="hidden" name="key" value={r.key} />
                          <input name="data_source" defaultValue={r.data_source ?? ''} aria-label={`Datakilde for ${r.name}`} />
                          <button className="btn small ghost" type="submit">Gem</button>
                        </form>
                      </td>
                      <td>{r.capabilities ?? '–'}</td>
                      <td>{r.last_sync_at ? dkDate(r.last_sync_at) : 'Aldrig'}</td>
                      <td>{r.last_error ?? '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {extra.length > 0 && (
        <div className="panel">
          <h2>Kendt i koden, men ikke i databasen</h2>
          <ul className="list">
            {extra.map((s) => (
              <li key={s.key}>
                <div><b>{s.key}</b><div className="muted">{s.note}</div>{s.missing.length > 0 && <div className="muted">Mangler: {s.missing.join(', ')}</div>}</div>
                <span className={`tag ${BADGE[s.state].cls}`}>{BADGE[s.state].label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="panel">
        <h2>Partnerkoblinger</h2>
        <p className="sub">Opret partneren under Partnere, vælg &quot;Automatisk via API&quot; og sæt nøglerne i Vercel. Koblingen er først aktiv, når begge nøgler findes. Indtil da håndteres henvisninger manuelt.</p>
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Partnertype</th><th>Typisk vej</th><th>Juridisk</th><th>Partnere</th></tr></thead>
          <tbody>{CONNECTOR_TYPES.map((c) => {
            const list = partners.filter((p) => p.category === c.category);
            return (<tr key={c.category}><td><b>{c.label}</b></td><td>{c.route}</td><td>{c.legal}</td>
              <td>{list.length === 0 ? <span className="muted">Ingen oprettet</span> : list.map((p) => { const l = partnerLink(p); return <div key={p.id}>{p.name} <span className={`tag ${l.state === 'active' ? 'active' : l.state === 'pending_config' ? 'pending' : 'off'}`}>{l.state === 'active' ? 'API aktiv' : l.state === 'pending_config' ? 'Mangler nøgler' : 'Manuel'}</span></div>; })}</td></tr>);
          })}</tbody>
        </table></div>
      </div>
    </>
  );
}
