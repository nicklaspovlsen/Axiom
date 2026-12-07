'use client';
import { useState } from 'react';

const nf = new Intl.NumberFormat('da-DK');
export default function EquityDemo() {
  const [value, setValue] = useState(4500000);
  const [debt, setDebt] = useState(2800000);
  const equity = Math.max(value - debt, 0);
  const ltv = value > 0 ? (debt / value) * 100 : 0;
  return (
    <div className="panel" aria-label="Interaktiv demonstration af boligformue">
      <div className="banner demo">Demonstration. Tallene er dine egne indtastninger og gemmes ikke. I AXIOM bygger overblikket på din egen boligprofil.</div>
      <div className="fld">
        <label htmlFor="d-v">Boligens værdi: <b>{nf.format(value)} kr.</b></label>
        <input id="d-v" type="range" min={500000} max={20000000} step={50000} value={value} onChange={(e) => setValue(+e.target.value)} />
      </div>
      <div className="fld">
        <label htmlFor="d-d">Samlet restgæld: <b>{nf.format(debt)} kr.</b></label>
        <input id="d-d" type="range" min={0} max={20000000} step={50000} value={debt} onChange={(e) => setDebt(+e.target.value)} />
      </div>
      <div className="grid2" aria-live="polite">
        <div className="metric"><span>Friværdi</span><b>{nf.format(equity)} kr.</b></div>
        <div className="metric"><span>Belåningsgrad</span><b>{ltv.toFixed(0)} %</b>{debt > value && <small>Gælden overstiger værdien</small>}</div>
      </div>
    </div>
  );
}
