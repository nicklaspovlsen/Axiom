import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { SHARE_FIELDS } from '@/lib/referrals';
import { dkDate } from '@/lib/format';
import { requestContact } from './actions';

export const dynamic = 'force-dynamic';

const CATEGORIES: [string, string][] = [
  ['bank', 'Banker'], ['realkredit', 'Realkredit'], ['forsikring', 'Forsikring'], ['arkitekt', 'Arkitekter'],
  ['entreprenoer', 'Entreprenører'], ['haandvaerker', 'Håndværkere'], ['koekken', 'Køkken'], ['interioer', 'Interiør'],
  ['energi', 'Energi'], ['flytning', 'Flytning'], ['boligadvokat', 'Boligadvokater'], ['byggesagkyndig', 'Byggesagkyndige'],
];
const STATUS: Record<string, string> = {
  requested: 'Anmodet', sent: 'Sendt til partner', in_contact: 'I dialog', offer_received: 'Tilbud modtaget',
  completed: 'Afsluttet', declined: 'Afvist', canceled: 'Annulleret',
};
const STEPS = ['requested', 'sent', 'in_contact', 'offer_received', 'completed'];

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();

  const [{ data: partners }, { data: referrals }] = await Promise.all([
    sb.from('partners').select('id, name, category, description, website').eq('status', 'active').order('name'),
    sb.from('partner_referrals').select('id, partner_id, category, request_type, status, created_at').eq('member_id', s.memberId).order('created_at', { ascending: false }),
  ]);
  const nameOf = new Map((partners ?? []).map((p) => [p.id, p.name]));

  return (
    <>
      <h1>AXIOM Marketplace</h1>
      <p className="sub">Udvalgte samarbejdspartnere inden for bolig. Du bestemmer selv, om og hvad der deles.</p>

      <div className="banner">
        AXIOM kan modtage betaling fra partnere, fx som fast gebyr eller for henvisninger. AXIOM har derfor en kommerciel interesse i, at du kontakter en partner. Det er ikke uafhængig rådgivning, og du er aldrig forpligtet til at bruge en partner.
      </div>

      {sp.ok && <div className="ok">Din anmodning er registreret. Du kan følge status herunder.</div>}
      {sp.err && <div className="err">{sp.err}</div>}

      {(referrals ?? []).length > 0 && (
        <div className="panel">
          <h2>Dine henvisninger</h2>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Partner</th><th>Type</th><th>Status</th><th>Anmodet</th></tr></thead>
              <tbody>
                {(referrals ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>{r.partner_id ? nameOf.get(r.partner_id) ?? 'Partner' : 'Partner fjernet'}</td>
                    <td>{r.request_type ?? r.category}</td>
                    <td>
                      <span className={`tag ${r.status === 'declined' || r.status === 'canceled' ? 'off' : r.status === 'completed' ? 'active' : 'pending'}`}>{STATUS[r.status] ?? r.status}</span>
                      {STEPS.includes(r.status) && <small className="muted"> trin {STEPS.indexOf(r.status) + 1} af {STEPS.length}</small>}
                    </td>
                    <td>{dkDate(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(partners ?? []).length === 0 ? (
        <div className="empty"><b>Ingen aktive partnere endnu</b>AXIOM har endnu ikke aktive samarbejdspartnere. Her vises kun partnere, der faktisk er indgået aftale med.</div>
      ) : (
        CATEGORIES.map(([key, label]) => {
          const list = (partners ?? []).filter((p) => p.category === key);
          if (list.length === 0) return null;
          return (
            <section key={key} style={{ padding: 0 }}>
              <h2 style={{ fontSize: '1.5rem' }}>{label}</h2>
              <div className="grid2">
                {list.map((p) => (
                  <div className="panel" key={p.id}>
                    <h3>{p.name}</h3>
                    {p.description && <p>{p.description}</p>}
                    {p.website && <p><a href={p.website} target="_blank" rel="noopener noreferrer">{p.website}</a></p>}
                    <details>
                      <summary><b>Anmod om kontakt</b></summary>
                      <form action={requestContact} style={{ marginTop: 14 }}>
                        <input type="hidden" name="partner_id" value={p.id} />
                        <label className="fld">Hvad ønsker du hjælp til?
                          <input name="request_type" maxLength={200} placeholder="Fx tilbud eller samtale" />
                        </label>
                        <label className="fld">Besked (valgfri)
                          <textarea name="message" rows={3} maxLength={2000} />
                        </label>
                        <p><b>Oplysninger, der må deles med {p.name}</b></p>
                        {SHARE_FIELDS.map(([k, l]) => (
                          <label className="check" key={k}><input type="checkbox" name="fields" value={k} /> {l}</label>
                        ))}
                        <label className="check">
                          <input type="checkbox" name="consent" required />
                          Jeg samtykker til, at AXIOM videregiver de valgte oplysninger til {p.name}, så de kan kontakte mig. Jeg kan tilbagekalde samtykket under Indstillinger.
                        </label>
                        <button className="btn small" type="submit">Send anmodning</button>
                      </form>
                    </details>
                  </div>
                ))}
              </div>
            </section>
          );
        })
      )}
    </>
  );
}
