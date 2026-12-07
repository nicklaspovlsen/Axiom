import { SHARE_FIELDS } from '@/lib/referrals';

export const REFERRAL_STATUS: Record<string, string> = {
  requested: 'Anmodet', sent: 'Sendt til partner', in_contact: 'I kontakt', offer_received: 'Tilbud modtaget',
  completed: 'Afsluttet', declined: 'Afvist', canceled: 'Annulleret',
};

export interface PartnerOption { id: string; name: string; category: string; description?: string | null }
export interface ReferralRow {
  id: string; category: string; request_type: string | null; status: string; created_at: string; partners: { name: string } | null;
}

// Fælles henvisningsformular (server-komponent). Samtykke er obligatorisk og gives pr. anmodning.
export function PartnerReferralForm({ action, partners, requestTypes }: {
  action: (fd: FormData) => Promise<void>; partners: PartnerOption[]; requestTypes: string[];
}) {
  return (
    <form action={action}>
      <div className="field-row">
        <label className="fld">Partner
          <select name="partner_id" required defaultValue="">
            <option value="" disabled>Vælg partner</option>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="fld">Type af anmodning
          <select name="request_type" required defaultValue="">
            <option value="" disabled>Vælg type</option>
            {requestTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <label className="fld">Besked til partneren (valgfri)
        <textarea name="message" rows={3} maxLength={2000} />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
        <legend style={{ fontWeight: 600, marginBottom: 8 }}>Oplysninger, partneren må få</legend>
        {SHARE_FIELDS.map(([k, label]) => (
          <label className="check" key={k}><input type="checkbox" name="share" value={k} />{label}</label>
        ))}
        <small className="sub">Kun det, du afkrydser, deles. Intet er afkrydset på forhånd.</small>
      </fieldset>
      <label className="check">
        <input type="checkbox" name="consent" required />
        <span><b>Samtykke (obligatorisk):</b> Jeg giver AXIOM lov til at videregive de afkrydsede oplysninger til den valgte partner, så partneren kan kontakte mig om denne anmodning. Jeg kan til enhver tid tilbagekalde samtykket.</span>
      </label>
      <button className="btn" type="submit">Send henvisningsanmodning</button>
    </form>
  );
}

export function ReferralList({ rows }: { rows: ReferralRow[] }) {
  if (!rows.length) return <div className="empty"><b>Ingen henvisninger endnu</b>Dine anmodninger og deres status vises her.</div>;
  return (
    <div className="table-wrap"><table className="t">
      <thead><tr><th>Dato</th><th>Partner</th><th>Anmodning</th><th>Status</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id}>
          <td>{new Intl.DateTimeFormat('da-DK').format(new Date(r.created_at))}</td>
          <td>{r.partners?.name ?? '–'}</td><td>{r.request_type ?? '–'}</td>
          <td><span className={`tag ${r.status === 'declined' || r.status === 'canceled' ? 'off' : r.status === 'requested' ? 'pending' : 'active'}`}>{REFERRAL_STATUS[r.status] ?? r.status}</span></td>
        </tr>))}</tbody>
    </table></div>
  );
}
