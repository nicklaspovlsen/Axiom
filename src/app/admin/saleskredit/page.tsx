import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getCreditModel } from '@/lib/credit';
import { kr, dkDate, num } from '@/lib/format';
import { saveCreditModel, runAccrual, useCredit } from './actions';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */

const f = (v: string | undefined) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && String(v ?? '') !== '' ? n : null; };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const m = await getCreditModel();
  const { data: entries } = await sb.from('sale_credit_entries').select('member_id, kind, amount, created_at, note, members(profiles(full_name))').order('created_at', { ascending: false }).limit(2000);
  const rows: any[] = entries ?? [];
  const bal = new Map<string, { name: string; sum: number }>();
  for (const e of rows) { const b = bal.get(e.member_id) ?? { name: e.members?.profiles?.full_name ?? 'Medlem', sum: 0 }; b.sum += Number(e.amount); bal.set(e.member_id, b); }
  const total = [...bal.values()].reduce((a, b) => a + Math.max(0, b.sum), 0);

  // Beregner (kun regneark: intet gemmes)
  const fee = f(sp.fee), pct = f(sp.pct), fl = f(sp.fee_sale), ref = f(sp.ref) ?? 0, mem = f(sp.members);
  const perMonth = fee != null && pct != null ? fee * pct / 100 : null;
  const after = (months: number) => (perMonth != null ? perMonth * months : null);
  const used = (months: number) => { const a = after(months); return a != null && fl != null ? Math.min(a, fl, m.cap_per_sale != null ? m.cap_per_sale / 100 : Infinity) : null; };

  return (
    <>
      {sp.ok && <div className="ok">{sp.ok === '1' ? 'Gemt.' : sp.ok}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}
      <div className="panel">
        <h2>Saleskredit</h2>
        <p className="muted">Medlemmer optjener kredit af kontingentet. Kreditten kan kun bruges til salær ved salg gennem en samarbejdsmægler. Intet vises for medlemmer, før modellen er slået til og vilkårsteksten er godkendt.</p>
        <form action={saveCreditModel}>
          <label className="check"><input type="checkbox" name="enabled" defaultChecked={m.enabled} /> <span>Model aktiv (vises for medlemmer)</span></label>
          <div className="field-row three">
            <label className="fld">Andel af kontingent der bliver til kredit (%)<input name="accrual_percent" inputMode="decimal" defaultValue={m.accrual_percent ?? ''} /></label>
            <label className="fld">Ventetid (måneder)<input name="waiting_months" inputMode="numeric" defaultValue={m.waiting_months} /></label>
            <label className="fld">Loft pr. salg (kr.)<input name="cap_per_sale" inputMode="numeric" defaultValue={m.cap_per_sale ? Math.round(m.cap_per_sale / 100) : ''} /></label>
          </div>
          <label className="fld">Tilskrivningsperiode for henvisning (måneder)<input name="attribution_months" inputMode="numeric" defaultValue={m.attribution_months ?? ''} /></label>
          <label className="fld">Vilkår (vises for medlemmer, skal godkendes af jurist)<textarea name="text" rows={6} defaultValue={m.text} /></label>
          <button className="btn" type="submit">Gem</button>
        </form>
      </div>

      <div className="panel">
        <h2>Beregner</h2>
        <p className="muted">Prøv satser af. Intet gemmes. Indtast egne tal.</p>
        <form method="get">
          <div className="field-row three">
            <label className="fld">Kontingent pr. måned (kr.)<input name="fee" defaultValue={sp.fee ?? ''} inputMode="decimal" /></label>
            <label className="fld">Andel til kredit (%)<input name="pct" defaultValue={sp.pct ?? ''} inputMode="decimal" /></label>
            <label className="fld">Mæglers salær (kr. inkl. moms)<input name="fee_sale" defaultValue={sp.fee_sale ?? ''} inputMode="decimal" /></label>
          </div>
          <div className="field-row">
            <label className="fld">Henvisningsgebyr fra mægler pr. salg (kr.)<input name="ref" defaultValue={sp.ref ?? ''} inputMode="decimal" /></label>
            <label className="fld">Antal medlemmer<input name="members" defaultValue={sp.members ?? ''} inputMode="numeric" /></label>
          </div>
          <button className="btn ghost" type="submit">Beregn</button>
        </form>
        {perMonth != null && (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Efter</th><th>Optjent pr. medlem</th><th>Brugt ved salg</th><th>AXIOM betaler</th><th>AXIOM netto efter gebyr</th><th>Samlet forpligtelse</th></tr></thead>
            <tbody>{[12, 24, 36, 60, 120].map((mo) => { const a = after(mo)!; const u = used(mo); return (
              <tr key={mo}><td>{mo} md.</td><td>{num(Math.round(a))} kr.</td><td>{u == null ? '–' : `${num(Math.round(u))} kr.`}</td><td>{u == null ? '–' : `${num(Math.round(u))} kr.`}</td><td>{u == null ? '–' : `${num(Math.round(ref - u))} kr.`}</td><td>{mem != null ? `${num(Math.round(a * mem))} kr.` : '–'}</td></tr>); })}</tbody>
          </table></div>
        )}
        {perMonth != null && <p className="muted">Ventetiden på {m.waiting_months} måneder er ikke indregnet. Negativ nettoværdi betyder, at AXIOM finansierer forskellen.</p>}
      </div>

      <div className="panel">
        <h2>Kreditkonti</h2>
        <p><b>Samlet udestående kredit:</b> {kr(total)} <span className="muted">(forpligtelse, som skal bogføres)</span></p>
        <form action={runAccrual}><button className="btn ghost" type="submit">Kør optjening for denne måned</button></form>
        {bal.size === 0 ? <p className="muted">Ingen posteringer endnu.</p> : (
          <div className="table-wrap"><table className="t"><thead><tr><th>Medlem</th><th>Saldo</th></tr></thead>
            <tbody>{[...bal.entries()].map(([id, b]) => <tr key={id}><td>{b.name}</td><td>{kr(b.sum)}</td></tr>)}</tbody></table></div>
        )}
        <h3>Registrér brug ved gennemført salg</h3>
        <form action={useCredit}>
          <div className="field-row three">
            <label className="fld">Medlem<select name="member_id" required>{[...bal.entries()].map(([id, b]) => <option key={id} value={id}>{b.name}</option>)}</select></label>
            <label className="fld">Beløb (kr.)<input name="amount" inputMode="decimal" required /></label>
            <label className="fld">Salgssag-ID <small>Valgfrit</small><input name="sale_id" /></label>
          </div>
          <label className="fld">Note<input name="note" /></label>
          <button className="btn" type="submit">Registrér</button>
        </form>
        <p className="muted">Beløbet begrænses automatisk til saldoen og loftet pr. salg.</p>
        <h3>Seneste posteringer</h3>
        <ul className="list">{rows.slice(0, 20).map((e, i) => <li key={i}><span>{e.members?.profiles?.full_name ?? 'Medlem'} · {e.note ?? e.kind}</span><span>{kr(Number(e.amount))} · {dkDate(e.created_at)}</span></li>)}</ul>
      </div>
    </>
  );
}
