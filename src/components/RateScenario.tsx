'use client';
import { useMemo, useState } from 'react';

export interface ScenarioLoan {
  id: string; label: string; balance: number; rate: number; contribution: number; term: number; amortization: string; monthly: number | null;
}

const nf = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 0 });
const kr = (n: number) => `${nf.format(Math.round(n))} kr.`;

// Månedlig ydelse. Annuitet: P*r/(1-(1+r)^-n). Afdragsfri: kun rente. Serie: første (højeste) ydelse = P/n + P*r.
export function payment(balance: number, annualPct: number, years: number, kind: string): number | null {
  if (!(balance > 0) || !(years > 0)) return null;
  const n = Math.round(years * 12);
  const r = annualPct / 100 / 12;
  if (kind === 'afdragsfri') return balance * r;
  if (kind === 'serie') return balance / n + balance * r;
  if (r === 0) return balance / n;
  return (balance * r) / (1 - Math.pow(1 + r, -n));
}

export default function RateScenario({ loans }: { loans: ScenarioLoan[] }) {
  const [id, setId] = useState(loans[0]?.id ?? '');
  const loan = loans.find((l) => l.id === id) ?? loans[0];
  const [rate, setRate] = useState<string>(loan ? String(loan.rate) : '');
  const [kind, setKind] = useState<string>(loan?.amortization || 'annuitet');
  const [years, setYears] = useState<string>(loan ? String(loan.term) : '');

  function pick(v: string) {
    const l = loans.find((x) => x.id === v);
    setId(v);
    if (l) { setRate(String(l.rate)); setKind(l.amortization || 'annuitet'); setYears(String(l.term)); }
  }

  const res = useMemo(() => {
    if (!loan) return null;
    const total = (r: number) => r + loan.contribution; // bidragssats lægges oven i renten
    const rN = Number(rate.replace(',', '.')), yN = Number(years.replace(',', '.'));
    const base = payment(loan.balance, total(loan.rate), loan.term, loan.amortization || 'annuitet');
    const scen = Number.isFinite(rN) && Number.isFinite(yN) ? payment(loan.balance, total(rN), yN, kind) : null;
    return { base, scen };
  }, [loan, rate, kind, years]);

  if (!loan) return null;
  const diff = res?.base != null && res.scen != null ? res.scen - res.base : null;
  const incomplete = loans.length === 0;

  return (
    <div>
      <span className="tag est">Beregning, ikke rådgivning</span>
      <div className="field-row" style={{ marginTop: 16 }}>
        <label className="fld">Lån
          <select value={id} onChange={(e) => pick(e.target.value)}>
            {loans.map((l) => <option key={l.id} value={l.id}>{l.label} ({kr(l.balance)})</option>)}
          </select>
        </label>
        <label className="fld">Rente (% p.a.)
          <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
      </div>
      <div className="field-row">
        <label className="fld">Afdragsprofil
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="annuitet">Annuitet</option><option value="serie">Serie (første ydelse)</option><option value="afdragsfri">Afdragsfri</option>
          </select>
        </label>
        <label className="fld">Løbetid (år)
          <input inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} />
        </label>
      </div>
      {!incomplete && res && (
        <div className="grid3">
          <div className="metric"><span>Beregnet ydelse med nuværende vilkår</span><b>{res.base != null ? kr(res.base) : '–'}</b><small>pr. måned</small></div>
          <div className="metric"><span>Ny beregnet ydelse</span><b>{res.scen != null ? kr(res.scen) : '–'}</b><small>pr. måned</small></div>
          <div className="metric"><span>Forskel</span><b>{diff != null ? `${diff > 0 ? '+' : ''}${kr(diff)}` : '–'}</b><small>pr. måned (beregnet)</small></div>
        </div>
      )}
      <p className="sub" style={{ marginTop: 16 }}>
        Beregningen bruger restgælden, din rente plus bidragssats ({loan.contribution.toLocaleString('da-DK')} %) og en standard annuitetsformel. Den tager ikke højde for gebyrer, kurs, skat eller renteændringer og er ikke en tilbudt ydelse.
        {loan.monthly != null && <> Din registrerede ydelse er {kr(loan.monthly)}; afvigelser skyldes bl.a. terminer, gebyrer og forskelle i beregningsmetode.</>}
      </p>
    </div>
  );
}
