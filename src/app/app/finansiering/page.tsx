import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import { kr, dkDate, pct } from '@/lib/format';
import RateScenario, { type ScenarioLoan } from '@/components/RateScenario';
import { PartnerReferralForm, ReferralList, type PartnerOption, type ReferralRow } from '@/components/PartnerReferralForm';
import { saveLoan, deleteLoan, requestFinanceReferral } from './actions';

export const dynamic = 'force-dynamic';

const REQUEST_TYPES = [
  'Gennemgang af nuværende finansiering', 'Konkurrerende banktilbud', 'Rådgivning om låneomlægning',
  'Finansiering af boligforbedringer', 'Finansiering af fremtidigt boligkøb',
];
const inKr = (ore: number | null) => (ore == null ? '' : String(Math.round(ore / 100)));

export default async function Finansiering({ searchParams }: { searchParams: Promise<{ ok?: string; fejl?: string; rediger?: string }> }) {
  const q = await searchParams;
  const s = await requireMember();
  const sb = await supabaseServer();
  const prop = await primaryProperty(sb, s.memberId);

  const header = (<><h1>Lån og finansiering</h1><p className="sub">AXIOM Finance: overblik over dine lån, scenarieberegning og henvisning til banker og realkreditinstitutter.</p></>);
  if (!prop) return (<>{header}<div className="empty"><b>Ingen primær bolig</b>Tilføj din bolig under din profil, så kan du registrere lån her.</div></>);

  const { data: loans } = await sb.from('mortgage_loans').select('*').eq('property_id', prop.id).order('created_at');
  const { data: val } = await sb.from('property_valuations').select('estimate, kind, source, valuation_date').eq('property_id', prop.id)
    .order('valuation_date', { ascending: false }).limit(1).maybeSingle();
  const { data: partners } = await sb.from('partners').select('id, name, category, description').eq('status', 'active').in('category', ['bank', 'realkredit']).order('name');
  const { data: refs } = await sb.from('partner_referrals').select('id, category, request_type, status, created_at, partners(name)')
    .eq('member_id', s.memberId).in('category', ['bank', 'realkredit']).order('created_at', { ascending: false });

  const list = loans ?? [];
  const debt = list.reduce((a: number, l: any) => a + (l.balance ?? 0), 0);
  const monthly = list.reduce((a: number, l: any) => a + (l.monthly_payment ?? 0), 0);
  const ltv = val && val.estimate > 0 && list.length ? (debt / val.estimate) * 100 : null;
  const editing = list.find((l: any) => l.id === q.rediger) as any;
  const scenarioLoans: ScenarioLoan[] = list.filter((l: any) => l.balance && l.interest_rate != null && l.term_years)
    .map((l: any) => ({
      id: l.id, label: l.lender || l.loan_type || 'Lån', balance: l.balance / 100, rate: Number(l.interest_rate),
      contribution: Number(l.contribution_rate ?? 0), term: l.term_years, amortization: l.amortization ?? 'annuitet',
      monthly: l.monthly_payment != null ? l.monthly_payment / 100 : null,
    }));

  return (
    <>
      {header}
      {q.ok && <div className="ok">{q.ok}</div>}
      {q.fejl && <div className="err">{q.fejl}</div>}

      <div className="grid3" style={{ marginBottom: 24 }}>
        <div className="metric"><span>Samlet restgæld</span><b>{list.length ? kr(debt) : '–'}</b><small>{list.length} lån registreret af dig</small></div>
        <div className="metric"><span>Samlet månedlig ydelse</span><b>{list.length ? kr(monthly) : '–'}</b><small>Som du selv har oplyst</small></div>
        <div className="metric"><span>Belåningsgrad</span><b>{ltv != null ? pct(ltv) : '–'}</b>
          <small>{val ? `Restgæld i forhold til ${val.kind === 'automatic' ? 'automatisk' : val.kind === 'professional' ? 'professionel' : 'manuel'} vurdering på ${kr(val.estimate)} (${val.source}, ${dkDate(val.valuation_date)})` : 'Der mangler en boligvurdering, så belåningsgraden kan ikke beregnes.'}</small></div>
      </div>

      <div className="panel">
        <h2>Dine lån</h2>
        {!list.length ? <div className="empty"><b>Ingen lån registreret</b>Tilføj dine lån nedenfor. Tallene er dem, du selv indtaster.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Långiver</th><th>Type</th><th>Restgæld</th><th>Rente</th><th>Bidrag</th><th>Afdrag</th><th>Løbetid</th><th>Ydelse/md.</th><th></th></tr></thead>
            <tbody>{list.map((l: any) => (
              <tr key={l.id}>
                <td>{l.lender ?? '–'}<br /><small className="sub">{l.lender_kind === 'bank' ? 'Bank' : l.lender_kind === 'realkredit' ? 'Realkredit' : ''}</small></td>
                <td>{l.loan_type ?? '–'}</td><td>{kr(l.balance)}</td>
                <td>{l.interest_rate != null ? pct(Number(l.interest_rate), 2) : '–'}</td>
                <td>{l.contribution_rate != null ? pct(Number(l.contribution_rate), 2) : '–'}</td>
                <td>{l.amortization ?? '–'}</td><td>{l.term_years != null ? `${l.term_years} år` : '–'}</td><td>{kr(l.monthly_payment)}</td>
                <td><div className="row-actions">
                  <a className="btn ghost small" href={`?rediger=${l.id}#laan-form`}>Ret</a>
                  <form action={deleteLoan}><input type="hidden" name="id" value={l.id} /><button className="btn danger small" type="submit">Slet</button></form>
                </div></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      <div className="panel" id="laan-form">
        <h2>{editing ? 'Ret lån' : 'Tilføj lån'}</h2>
        <form action={saveLoan} key={editing?.id ?? 'new'}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="field-row three">
            <label className="fld">Långiver<input name="lender" defaultValue={editing?.lender ?? ''} /></label>
            <label className="fld">Type af långiver
              <select name="lender_kind" defaultValue={editing?.lender_kind ?? ''}><option value="">Ikke angivet</option><option value="bank">Bank</option><option value="realkredit">Realkredit</option></select></label>
            <label className="fld">Lånetype<small>fx fastforrentet, F5, kontantlån</small><input name="loan_type" defaultValue={editing?.loan_type ?? ''} /></label>
          </div>
          <div className="field-row three">
            <label className="fld">Restgæld (kr.)<input name="balance" inputMode="decimal" defaultValue={inKr(editing?.balance ?? null)} /></label>
            <label className="fld">Rente (%)<input name="interest_rate" inputMode="decimal" defaultValue={editing?.interest_rate ?? ''} /></label>
            <label className="fld">Bidragssats (%)<input name="contribution_rate" inputMode="decimal" defaultValue={editing?.contribution_rate ?? ''} /></label>
          </div>
          <div className="field-row three">
            <label className="fld">Afdragsprofil
              <select name="amortization" defaultValue={editing?.amortization ?? ''}><option value="">Ikke angivet</option><option value="annuitet">Annuitet</option><option value="serie">Serie</option><option value="afdragsfri">Afdragsfri</option></select></label>
            <label className="fld">Restløbetid (år)<input name="term_years" inputMode="numeric" defaultValue={editing?.term_years ?? ''} /></label>
            <label className="fld">Månedlig ydelse (kr.)<input name="monthly_payment" inputMode="decimal" defaultValue={inKr(editing?.monthly_payment ?? null)} /></label>
          </div>
          <div className="row-actions">
            <button className="btn" type="submit">{editing ? 'Gem ændringer' : 'Tilføj lån'}</button>
            {editing && <a className="btn ghost" href="/app/finansiering">Annuller</a>}
          </div>
        </form>
      </div>

      <div className="panel">
        <h2>Scenarieberegner</h2>
        {scenarioLoans.length ? <RateScenario loans={scenarioLoans} /> : (
          <div className="empty"><b>Kræver et lån med restgæld, rente og løbetid</b>Udfyld de tre felter på mindst ét lån for at beregne et scenarie.</div>
        )}
      </div>

      <div className="panel">
        <h2>Få hjælp fra en partner</h2>
        {!partners?.length ? (
          <div className="empty"><b>Der er endnu ikke indgået samarbejdsaftaler</b>Når AXIOM har aktive partnere blandt banker og realkreditinstitutter, kan du sende en henvisningsanmodning her.</div>
        ) : (
          <>
            <p className="sub">Du vælger selv, hvem der får hvilke oplysninger. Intet sendes uden dit samtykke. AXIOM giver ingen låneanbefalinger.</p>
            <PartnerReferralForm action={requestFinanceReferral} partners={partners as PartnerOption[]} requestTypes={REQUEST_TYPES} />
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
