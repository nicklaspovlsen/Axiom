import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import Chart from '@/components/Chart';
import { kr, dkDate, pct } from '@/lib/format';
import Link from 'next/link';

export const metadata = { title: 'Min boligformue' };
const KIND: Record<string, string> = { automatic: 'Automatisk estimat', professional: 'Ejendomsmægler', manual: 'Eget skøn' };

export default async function Boligformue() {
  const s = await requireMember();
  const sb = await supabaseServer();
  const prop = await primaryProperty(sb, s.memberId);
  if (!prop) return (<><h1>Min boligformue</h1><div className="empty"><b>Ingen bolig registreret</b><Link href="/app/bolig">Tilføj din bolig</Link> for at se din boligformue.</div></>);

  const [{ data: vals }, { data: loans }, { data: tx }] = await Promise.all([
    sb.from('property_valuations').select('*').eq('property_id', prop.id).order('valuation_date'),
    sb.from('mortgage_loans').select('balance').eq('property_id', prop.id),
    sb.from('property_transactions').select('*').or(`property_id.eq.${prop.id},property_id.is.null`).order('sale_date', { ascending: false }).limit(10),
  ]);
  const v = vals ?? [];
  const latest = v[v.length - 1];
  const hasDebt = (loans ?? []).some((l) => l.balance != null);
  const debt = (loans ?? []).reduce((a, l) => a + (l.balance ?? 0), 0);
  const equity = latest && hasDebt ? latest.estimate - debt : null;
  const ltv = latest && hasDebt ? (debt / latest.estimate) * 100 : null;
  const gain = latest && prop.purchase_price ? latest.estimate - prop.purchase_price : null;
  const gainPct = gain != null && prop.purchase_price ? (gain / prop.purchase_price) * 100 : null;
  const pts = v.map((x) => ({ label: `${dkDate(x.valuation_date)} (${KIND[x.kind]})`, value: x.estimate / 100, low: x.low ? x.low / 100 : null, high: x.high ? x.high / 100 : null }));

  return (
    <>
      <h1>Min boligformue</h1>
      <p className="sub">{prop.address}</p>
      <div className="grid3" style={{ marginBottom: 24 }}>
        <div className="metric"><span>Estimeret markedsværdi</span><b>{latest ? kr(latest.estimate) : '–'}</b><small>{latest ? `${KIND[latest.kind]} · ${dkDate(latest.valuation_date)}` : 'Ingen vurdering'}</small></div>
        <div className="metric"><span>Samlet restgæld</span><b>{hasDebt ? kr(debt) : '–'}</b><small>{hasDebt ? 'Fra dine registrerede lån' : 'Ingen lån registreret'}</small></div>
        <div className="metric"><span>Estimeret friværdi</span><b>{equity != null ? kr(equity) : '–'}</b><small>{ltv != null ? `Belåningsgrad ${pct(ltv, 0)}` : ''}</small></div>
      </div>

      <div className="panel">
        <h2>Værdiudvikling</h2>
        {pts.length === 0 ? <div className="empty"><b>Ingen vurderinger endnu</b>Grafen viser de vurderinger, du eller en rådgiver har registreret. Der er ingen automatisk opdatering uden en datakilde. <Link href="/app/bolig">Tilføj en vurdering</Link>.</div>
          : <><Chart points={pts} ariaLabel="Boligens registrerede vurderinger over tid" />{pts.length === 1 && <p className="muted" style={{ fontSize: '.88rem' }}>Der er kun én vurdering. Grafen vokser, når der kommer flere.</p>}</>}
      </div>

      <div className="grid2">
        <div className="panel">
          <h2>Siden købet</h2>
          {gain != null && gainPct != null ? <ul className="list"><li><span>Købspris</span><b>{kr(prop.purchase_price)}</b></li><li><span>Ændring i kr.</span><b>{kr(gain)}</b></li><li><span>Ændring i procent</span><b>{pct(gainPct)}</b></li></ul>
            : <div className="empty"><b>Kræver købspris og en vurdering</b></div>}
        </div>
        <div className="panel">
          <h2>Sammenligning med lokalområdet</h2>
          <div className="empty"><b>Ikke tilgængelig endnu</b>Kræver en licenseret boligmarkedsdatakilde, som endnu ikke er koblet til.</div>
        </div>
      </div>

      <div className="panel">
        <h2>Handler</h2>
        {(tx ?? []).length === 0 ? <div className="empty"><b>Ingen handler registreret</b>Sammenlignelige handler vises, når en datakilde er aktiv.</div> : (
          <div className="table-wrap"><table className="t"><thead><tr><th>Adresse</th><th>Dato</th><th>Pris</th><th>m²</th><th>Kilde</th></tr></thead>
            <tbody>{(tx ?? []).map((t) => <tr key={t.id}><td>{t.address ?? '–'}</td><td>{dkDate(t.sale_date)}</td><td>{kr(t.price)}</td><td>{t.area_m2 ?? '–'}</td><td>{t.source}{t.source_date ? `, ${dkDate(t.source_date)}` : ''}</td></tr>)}</tbody></table></div>
        )}
      </div>
    </>
  );
}
