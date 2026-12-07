import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import { kr, dkDate } from '@/lib/format';
import { PartnerReferralForm, ReferralList, type PartnerOption, type ReferralRow } from '@/components/PartnerReferralForm';
import { savePolicy, deletePolicy, requestInsuranceReferral } from './actions';

export const dynamic = 'force-dynamic';

const REQUEST_TYPES = ['Gennemgang af nuværende forsikringer', 'Konkurrerende forsikringstilbud', 'Gennemgang af dækning'];
const inKr = (ore: number | null) => (ore == null ? '' : String(Math.round(ore / 100)));
const cov = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export default async function Forsikring({ searchParams }: { searchParams: Promise<{ ok?: string; fejl?: string; rediger?: string }> }) {
  const q = await searchParams;
  const s = await requireMember();
  const sb = await supabaseServer();
  const prop = await primaryProperty(sb, s.memberId);

  const header = (
    <>
      <h1>Forsikring</h1>
      <p className="sub">AXIOM Insurance: saml dine forsikringer for din bolig ét sted.</p>
      <div className="banner">AXIOM yder ikke reguleret forsikringsrådgivning. Oversigten bygger udelukkende på det, du selv har skrevet, og er ikke en anbefaling.</div>
    </>
  );
  if (!prop) return (<>{header}<div className="empty"><b>Ingen primær bolig</b>Tilføj din bolig under din profil, så kan du registrere forsikringer her.</div></>);

  const { data: pols } = await sb.from('insurance_policies').select('*').eq('property_id', prop.id).order('created_at');
  const { data: partners } = await sb.from('partners').select('id, name, category, description').eq('status', 'active').eq('category', 'forsikring').order('name');
  const { data: refs } = await sb.from('partner_referrals').select('id, category, request_type, status, created_at, partners(name)')
    .eq('member_id', s.memberId).eq('category', 'forsikring').order('created_at', { ascending: false });

  const list = pols ?? [];
  const editing = list.find((p: any) => p.id === q.rediger) as any;
  const total = list.reduce((a: number, p: any) => a + (p.annual_premium ?? 0), 0);

  const seen = new Map<string, { label: string; by: Set<string> }>();
  list.forEach((p: any) => cov(p.coverage).forEach((c) => {
    const k = c.toLowerCase();
    const e = seen.get(k) ?? { label: c, by: new Set<string>() };
    e.by.add(p.policy_type || p.insurer || 'Police');
    seen.set(k, e);
  }));
  const overlaps = list.length >= 2 ? [...seen.values()].filter((e) => e.by.size >= 2) : [];

  return (
    <>
      {header}
      {q.ok && <div className="ok">{q.ok}</div>}
      {q.fejl && <div className="err">{q.fejl}</div>}

      <div className="panel">
        <div className="app-top"><h2>Dine forsikringer</h2><Link className="btn ghost small" href="/app/dokumenter?kategori=forsikring">Upload policer under Dokumenter</Link></div>
        {!list.length ? <div className="empty"><b>Ingen forsikringer registreret</b>Tilføj dine policer nedenfor.</div> : (
          <>
            <p className="sub">Samlet årlig præmie, som du selv har oplyst: <b>{kr(total)}</b></p>
            <div className="table-wrap"><table className="t">
              <thead><tr><th>Selskab</th><th>Type</th><th>Præmie/år</th><th>Selvrisiko</th><th>Fornyelse</th><th>Dækning</th><th></th></tr></thead>
              <tbody>{list.map((p: any) => (
                <tr key={p.id}>
                  <td>{p.insurer ?? '–'}</td><td>{p.policy_type ?? '–'}</td><td>{kr(p.annual_premium)}</td><td>{kr(p.deductible)}</td><td>{dkDate(p.renewal_date)}</td>
                  <td>{cov(p.coverage).join(', ') || '–'}</td>
                  <td><div className="row-actions">
                    <a className="btn ghost small" href={`?rediger=${p.id}#police-form`}>Ret</a>
                    <form action={deletePolicy}><input type="hidden" name="id" value={p.id} /><button className="btn danger small" type="submit">Slet</button></form>
                  </div></td>
                </tr>))}</tbody>
            </table></div>
          </>
        )}
      </div>

      {list.length >= 2 && (
        <div className="panel">
          <h2>Mulige overlap (tjek selv)</h2>
          {overlaps.length ? (
            <>
              <ul className="list">{overlaps.map((o) => <li key={o.label}><span><b>{o.label}</b></span><span className="sub">Nævnt under: {[...o.by].join(', ')}</span></li>)}</ul>
              <p className="sub" style={{ marginTop: 12 }}>Udledt alene af de dækningspunkter, du selv har skrevet. Det er ikke en vurdering af, om du er dobbelt dækket. Tjek dine policevilkår eller spørg dit selskab.</p>
            </>
          ) : <div className="empty"><b>Ingen overlap fundet</b>Ingen dækningspunkter, du har skrevet, forekommer under flere policer.</div>}
        </div>
      )}

      <div className="panel" id="police-form">
        <h2>{editing ? 'Ret police' : 'Tilføj police'}</h2>
        <form action={savePolicy} key={editing?.id ?? 'new'}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="field-row">
            <label className="fld">Forsikringsselskab<input name="insurer" defaultValue={editing?.insurer ?? ''} /></label>
            <label className="fld">Policetype<small>fx husforsikring, indboforsikring</small><input name="policy_type" defaultValue={editing?.policy_type ?? ''} /></label>
          </div>
          <div className="field-row three">
            <label className="fld">Årlig præmie (kr.)<input name="annual_premium" inputMode="decimal" defaultValue={inKr(editing?.annual_premium ?? null)} /></label>
            <label className="fld">Selvrisiko (kr.)<input name="deductible" inputMode="decimal" defaultValue={inKr(editing?.deductible ?? null)} /></label>
            <label className="fld">Fornyelsesdato<input name="renewal_date" type="date" defaultValue={editing?.renewal_date ?? ''} /></label>
          </div>
          <label className="fld">Dækning<small>Kommasepareret, fx brand, storm, svamp, indbrud</small>
            <textarea name="coverage" rows={2} defaultValue={editing ? cov(editing.coverage).join(', ') : ''} /></label>
          <div className="row-actions">
            <button className="btn" type="submit">{editing ? 'Gem ændringer' : 'Tilføj police'}</button>
            {editing && <a className="btn ghost" href="/app/forsikring">Annuller</a>}
          </div>
        </form>
      </div>

      <div className="panel">
        <h2>Få hjælp fra en partner</h2>
        {!partners?.length ? (
          <div className="empty"><b>Der er endnu ikke indgået samarbejdsaftaler</b>Når AXIOM har aktive forsikringspartnere, kan du sende en henvisningsanmodning her.</div>
        ) : (
          <>
            <p className="sub">Du vælger selv, hvem der får hvilke oplysninger. Intet sendes uden dit samtykke.</p>
            <PartnerReferralForm action={requestInsuranceReferral} partners={partners as PartnerOption[]} requestTypes={REQUEST_TYPES} />
          </>
        )}
      </div>

      <div className="panel">
        <h2>Dine henvisninger</h2>
        <ReferralList rows={(refs ?? []) as unknown as ReferralRow[]} />
      </div>
    </>
  );
}
