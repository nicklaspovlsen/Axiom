import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate, pct } from '@/lib/format';
import { partnerLink, keyName, secretName, prefixOk } from '@/lib/connectors';
import { FlashMessage, readFlash } from '../_shared';
import { savePartner, deletePartner, saveAgreement, deleteAgreement, setReferralStatus } from './actions';

export const dynamic = 'force-dynamic';

const CATEGORIES: [string, string][] = [
  ['bank', 'Bank'], ['realkredit', 'Realkredit'], ['forsikring', 'Forsikring'], ['pension', 'Pension'], ['maegler', 'Ejendomsmægler'], ['arkitekt', 'Arkitekt'],
  ['entreprenoer', 'Entreprenør'], ['haandvaerker', 'Håndværkere'], ['koekken', 'Køkken'], ['interioer', 'Interiør'],
  ['energi', 'Energi'], ['flytning', 'Flytning'], ['boligadvokat', 'Boligadvokat'], ['byggesagkyndig', 'Byggesagkyndig'],
];
const catLabel = Object.fromEntries(CATEGORIES);
const PSTATUS: [string, string][] = [['draft', 'Kladde'], ['active', 'Aktiv'], ['paused', 'Pauset']];
const MODELS: [string, string][] = [
  ['annual_fee', 'Årligt gebyr'], ['per_qualified_referral', 'Pr. kvalificeret henvisning'],
  ['per_completed_customer', 'Pr. gennemført kunde'], ['custom', 'Individuel'],
];
const ASTATUS: [string, string][] = [['draft', 'Kladde'], ['active', 'Aktiv'], ['ended', 'Afsluttet']];
const RSTATUS: [string, string][] = [
  ['requested', 'Anmodet'], ['sent', 'Sendt'], ['in_contact', 'I kontakt'], ['offer_received', 'Tilbud modtaget'],
  ['completed', 'Gennemført'], ['declined', 'Afvist'], ['canceled', 'Annulleret'],
];
const lbl = (list: [string, string][], k: string) => list.find(([v]) => v === k)?.[1] ?? k;

interface Partner { id: string; name: string; category: string; description: string | null; website: string | null; contact_email: string | null; status: string; integration_mode: string | null; webhook_url: string | null; env_prefix: string | null }
interface Agreement { id: string; partner_id: string; model: string; amount: number | null; terms: string | null; member_benefit: string | null; starts_on: string | null; ends_on: string | null; status: string }
interface Referral { id: string; partner_id: string | null; category: string; request_type: string | null; status: string; created_at: string; partners: { name: string } | null; members: { profiles: { full_name: string | null } | null } | null }

function Options({ list }: { list: [string, string][] }) {
  return <>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</>;
}

function PartnerForm({ p }: { p?: Partner }) {
  return (
    <form action={savePartner}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="field-row">
        <label className="fld">Navn<input name="name" defaultValue={p?.name ?? ''} required /></label>
        <label className="fld">Kategori
          <select name="category" defaultValue={p?.category ?? 'bank'}><Options list={CATEGORIES} /></select>
        </label>
      </div>
      <label className="fld">Beskrivelse<textarea name="description" rows={3} defaultValue={p?.description ?? ''} /></label>
      <div className="field-row three">
        <label className="fld">Hjemmeside<input name="website" type="url" defaultValue={p?.website ?? ''} /></label>
        <label className="fld">Kontakt-e-mail<input name="contact_email" type="email" defaultValue={p?.contact_email ?? ''} /></label>
        <label className="fld">Status
          <select name="status" defaultValue={p?.status ?? 'draft'}><Options list={PSTATUS} /></select>
          <small>Kan kun sættes til Aktiv, hvis partneren har en aktiv aftale.</small>
        </label>
      </div>
      <div className="field-row three">
        <label className="fld">Henvisninger sendes
          <select name="integration_mode" defaultValue={p?.integration_mode ?? 'manual'}>
            <option value="manual">Manuelt (admin følger op)</option><option value="webhook">Automatisk via API (webhook)</option>
          </select>
        </label>
        <label className="fld">Webhook-URL (https)<input name="webhook_url" type="url" defaultValue={p?.webhook_url ?? ''} placeholder="https://partner.dk/api/axiom" /></label>
        <label className="fld">Miljø-præfiks<input name="env_prefix" defaultValue={p?.env_prefix ?? ''} placeholder="SPAREKASSEN" />
          <small>Nøglerne sættes i Vercel som {prefixOk(p?.env_prefix) ? <><code>{keyName(p!.env_prefix!)}</code> og <code>{secretName(p!.env_prefix!)}</code></> : <><code>PARTNER_PRÆFIKS_API_KEY</code> og <code>PARTNER_PRÆFIKS_WEBHOOK_SECRET</code></>}. Aldrig her.</small>
        </label>
      </div>
      {p?.integration_mode === 'webhook' && (() => { const l = partnerLink(p); return <p className="muted">API-kobling: <span className={`tag ${l.state === 'active' ? 'active' : 'pending'}`}>{l.state === 'active' ? 'Aktiv' : 'Afventer konfiguration'}</span> {l.missing.map((m) => <code key={m} style={{ marginLeft: 6 }}>{m}</code>)}</p>; })()}
      <button className="btn small" type="submit">{p ? 'Gem partner' : 'Opret partner'}</button>
    </form>
  );
}

function AgreementForm({ partnerId, a }: { partnerId: string; a?: Agreement }) {
  return (
    <form action={saveAgreement} className="panel" style={{ marginBottom: 12 }}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <input type="hidden" name="partner_id" value={partnerId} />
      <div className="field-row three">
        <label className="fld">Model<select name="model" defaultValue={a?.model ?? 'annual_fee'}><Options list={MODELS} /></select></label>
        <label className="fld">Beløb (kr.)<input name="amount" inputMode="decimal" defaultValue={a?.amount != null ? String(a.amount / 100).replace('.', ',') : ''} /></label>
        <label className="fld">Status<select name="status" defaultValue={a?.status ?? 'draft'}><Options list={ASTATUS} /></select></label>
      </div>
      <div className="field-row">
        <label className="fld">Start<input name="starts_on" type="date" defaultValue={a?.starts_on ?? ''} /></label>
        <label className="fld">Slut<input name="ends_on" type="date" defaultValue={a?.ends_on ?? ''} /></label>
      </div>
      <label className="fld">Vilkår (internt)<textarea name="terms" rows={2} defaultValue={a?.terms ?? ''} /></label>
      <label className="fld">Medlemsfordel (vises for medlemmer)<textarea name="member_benefit" rows={2} defaultValue={a?.member_benefit ?? ''} /></label>
      <button className="btn small ghost" type="submit">{a ? 'Gem aftale' : 'Tilføj aftale'}</button>
    </form>
  );
}

export default async function PartnerePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff();
  const isAdmin = session.role === 'admin';
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();

  const [{ data: partnersRaw }, { data: agrRaw }, { data: refRaw }] = await Promise.all([
    sb.from('partners').select('*').order('name'),
    sb.from('partner_agreements').select('*').order('created_at', { ascending: false }),
    sb.from('partner_referrals').select('id, partner_id, category, request_type, status, created_at, partners(name), members(profiles(full_name))').order('created_at', { ascending: false }).limit(1000),
  ]);
  const partners = (partnersRaw ?? []) as Partner[];
  const agreements = (agrRaw ?? []) as Agreement[];
  const referrals = (refRaw ?? []) as unknown as Referral[];

  const stats = new Map<string, { total: number; completed: number }>();
  for (const r of referrals) {
    if (!r.partner_id) continue;
    const s = stats.get(r.partner_id) ?? { total: 0, completed: 0 };
    s.total += 1;
    if (r.status === 'completed') s.completed += 1;
    stats.set(r.partner_id, s);
  }

  return (
    <>
      <h1>Partnere</h1>
      <p className="sub">Partnere, aftaler og henvisninger. {isAdmin ? 'Kun administratorer kan ændre.' : 'Du har læseadgang. Kun administratorer kan ændre.'}</p>
      <FlashMessage flash={flash} />

      {isAdmin && (
        <div className="panel">
          <h2>Ny partner</h2>
          <PartnerForm />
        </div>
      )}

      <div className="panel">
        <h2>Partnere og konvertering</h2>
        {partners.length === 0 ? (
          <div className="empty"><b>Ingen partnere endnu</b>Der er ikke oprettet nogen partnere.</div>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Navn</th><th>Kategori</th><th>Status</th><th>Aktive aftaler</th><th>Henvisninger</th><th>Konverteringsrate</th></tr></thead>
              <tbody>
                {partners.map((p) => {
                  const st = stats.get(p.id);
                  const activeAgr = agreements.filter((a) => a.partner_id === p.id && a.status === 'active').length;
                  return (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{catLabel[p.category] ?? p.category}</td>
                      <td><span className={`tag ${p.status === 'active' ? 'active' : p.status === 'paused' ? 'pending' : 'off'}`}>{lbl(PSTATUS, p.status)}</span></td>
                      <td>{activeAgr}</td>
                      <td>{st?.total ?? 0}</td>
                      <td>{st && st.total > 0 ? `${pct((st.completed / st.total) * 100)} (${st.completed}/${st.total})` : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>Konverteringsrate = gennemførte henvisninger / alle henvisninger til partneren.</p>
      </div>

      {partners.map((p) => {
        const agr = agreements.filter((a) => a.partner_id === p.id);
        return (
          <details key={p.id} className="panel adm-details">
            <summary><b>{p.name}</b> <span className="muted">· {catLabel[p.category] ?? p.category} · {lbl(PSTATUS, p.status)}</span></summary>
            <div style={{ marginTop: 16 }}>
              {isAdmin ? (
                <>
                  <PartnerForm p={p} />
                  <form action={deletePartner} style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="btn small danger" type="submit">Slet partner og aftaler</button>
                  </form>
                </>
              ) : (
                <p>{p.description ?? 'Ingen beskrivelse.'}</p>
              )}
              <h3 style={{ marginTop: 24 }}>Aftaler</h3>
              {agr.length === 0 && <div className="empty"><b>Ingen aftaler</b>Partneren kan ikke aktiveres uden en aktiv aftale.</div>}
              {agr.map((a) => (
                <div key={a.id}>
                  {isAdmin ? (
                    <>
                      <AgreementForm partnerId={p.id} a={a} />
                      <form action={deleteAgreement} style={{ marginBottom: 16 }}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="partner_id" value={p.id} />
                        <button className="btn small danger" type="submit">Slet aftale</button>
                      </form>
                    </>
                  ) : (
                    <p>{lbl(MODELS, a.model)} · {kr(a.amount)} · {lbl(ASTATUS, a.status)} · {dkDate(a.starts_on)} – {dkDate(a.ends_on)}</p>
                  )}
                </div>
              ))}
              {isAdmin && (<><h3>Ny aftale</h3><AgreementForm partnerId={p.id} /></>)}
            </div>
          </details>
        );
      })}

      <div className="panel">
        <h2>Henvisninger</h2>
        {referrals.length === 0 ? (
          <div className="empty"><b>Ingen henvisninger</b>Medlemmer har ikke bedt om henvisninger endnu.</div>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Oprettet</th><th>Medlem</th><th>Partner</th><th>Kategori</th><th>Type</th><th>Status</th></tr></thead>
              <tbody>
                {referrals.slice(0, 100).map((r) => (
                  <tr key={r.id}>
                    <td>{dkDate(r.created_at)}</td>
                    <td>{r.members?.profiles?.full_name ?? '–'}</td>
                    <td>{r.partners?.name ?? '–'}</td>
                    <td>{catLabel[r.category] ?? r.category}</td>
                    <td>{r.request_type ?? '–'}</td>
                    <td>
                      {isAdmin ? (
                        <form action={setReferralStatus} className="row-actions">
                          <input type="hidden" name="id" value={r.id} />
                          <select name="status" defaultValue={r.status} aria-label="Status"><Options list={RSTATUS} /></select>
                          <button className="btn small ghost" type="submit">Gem</button>
                        </form>
                      ) : lbl(RSTATUS, r.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {referrals.length > 100 && <p className="sub">Viser de seneste 100 af {referrals.length}.</p>}
      </div>

      <div className="panel">
        <h2>Udestående afregninger</h2>
        <div className="empty"><b>Registreres ikke endnu</b>Afregning med partnere (fakturering og udestående beløb) er ikke bygget. Aftalernes beløb er kun stamdata.</div>
      </div>
    </>
  );
}
