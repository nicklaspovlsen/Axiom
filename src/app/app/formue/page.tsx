import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { cryptoPricesDkk } from '@/lib/crypto';
import { kr, dkDate, num } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import { addAsset, importCsv, deleteAsset } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Samlet formue' };
// Rækkefølge og grupper i oversigten. Aktier, ETF og krypto får hver sin gruppe.
const GROUPS = [
  { id: 'aktier', title: 'Aktier', kinds: ['stock'] },
  { id: 'etf', title: 'ETF og fonde', kinds: ['fund'] },
  { id: 'krypto', title: 'Krypto', kinds: ['crypto'] },
  { id: 'kontanter', title: 'Kontanter og konti', kinds: ['cash'] },
  { id: 'pension', title: 'Pension', kinds: ['pension'] },
  { id: 'andet', title: 'Andet', kinds: ['other'] },
  { id: 'gaeld', title: 'Anden gæld (ikke bolig)', kinds: ['debt'] },
];
const KIND: Record<string, string> = { stock: 'Aktier', fund: 'Fonde og ETF', crypto: 'Krypto', cash: 'Kontanter og konti', pension: 'Pension', other: 'Andet', debt: 'Anden gæld (ikke bolig)' };

export default async function Formue({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [{ data: assets }, { data: props }] = await Promise.all([
    sb.from('member_assets').select('*').eq('member_id', s.memberId).order('created_at'),
    sb.from('properties').select('id, address').eq('member_id', s.memberId),
  ]);
  const ids = (props ?? []).map((p) => p.id);
  const [{ data: vals }, { data: loans }] = ids.length
    ? await Promise.all([
        sb.from('property_valuations').select('property_id, estimate, valuation_date, kind').in('property_id', ids).order('valuation_date'),
        sb.from('mortgage_loans').select('property_id, balance').in('property_id', ids),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];
  const list = assets ?? [];
  const live = await cryptoPricesDkk(list.filter((a) => a.kind === 'crypto' && a.symbol).map((a) => a.symbol!));

  // Værdi i øre pr. post. Krypto med kendt kurs bruger live kurs. Ellers bruges medlemmets egen værdi.
  const priced = list.map((a) => {
    // Pluto-poster har allerede en dagsaktuel værdi fra Pluto og omregnes ikke.
    const price = a.source !== 'pluto' && a.kind === 'crypto' && a.symbol && a.quantity != null ? live?.prices[a.symbol.toUpperCase()] : undefined;
    const isLive = price != null;
    const val = isLive ? Math.round(Number(a.quantity) * price! * 100) : a.value;
    return { ...a, val: val as number | null, isLive };
  });
  const propRows = (props ?? []).map((p) => {
    const v = (vals ?? []).filter((x: any) => x.property_id === p.id).pop();
    const debt = (loans ?? []).filter((l: any) => l.property_id === p.id).reduce((a: number, l: any) => a + (l.balance ?? 0), 0);
    return { ...p, value: v?.estimate as number | undefined, vdate: v?.valuation_date as string | undefined, debt };
  });
  const homeValue = propRows.reduce((a, p) => a + (p.value ?? 0), 0);
  const homeDebt = propRows.reduce((a, p) => a + p.debt, 0);
  const assetSum = priced.filter((a) => a.kind !== 'debt').reduce((a, x) => a + (x.val ?? 0), 0);
  const otherDebt = priced.filter((a) => a.kind === 'debt').reduce((a, x) => a + (x.val ?? 0), 0);
  const net = homeValue + assetSum - homeDebt - otherDebt;
  const missing = priced.filter((a) => a.val == null).length;
  const plutoRows = priced.filter((a) => a.source === 'pluto');
  const plutoAt = plutoRows.reduce<string | null>((m, a) => (!m || a.created_at > m ? a.created_at : m), null);
  const fmtAt = (iso: string) => new Date(iso).toLocaleString('da-DK', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen' });

  return (
    <>
      <h1>Samlet formue</h1>
      <p className="sub">Bolig og boliglån hentes fra Min bolig. Her tilføjer du alt andet: aktier, krypto, konti og anden gæld.</p>
      {sp.ok && <div className="ok">{sp.ok}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}
      <div className="banner">Overblikket er ikke rådgivning og viser ikke, om du bør købe eller sælge noget. Værdier markeret "selvindtastet" er dine egne tal på den angivne dato. Kryptokurser er hentet fra CoinGecko og kan være få minutter gamle.</div>

      <div className="grid3" style={{ marginBottom: 24 }}>
        <div className="metric"><span>Samlet formue (netto)</span><b>{kr(net)}</b><small>Bolig, lån, aktiver og anden gæld</small></div>
        <div className="metric"><span>Bolig (værdi minus lån)</span><b>{homeValue ? kr(homeValue - homeDebt) : '–'}</b><small>{homeValue ? 'Fra dine registrerede vurderinger og lån' : 'Ingen vurdering registreret'}</small></div>
        <div className="metric"><span>Andre aktiver minus gæld</span><b>{kr(assetSum - otherDebt)}</b><small>{missing ? `${missing} post(er) uden værdi er ikke med` : 'Fra tabellen herunder'}</small></div>
      </div>

      <div className="panel">
        <h2>Bolig</h2>
        {propRows.length === 0 ? <div className="empty"><b>Ingen bolig</b><Link href="/app/bolig">Tilføj din bolig</Link>.</div> : (
          <ul className="list">{propRows.map((p) => <li key={p.id}><span>{p.address}<br /><small className="muted">{p.value ? `Vurdering ${dkDate(p.vdate)}` : 'Ingen vurdering'}{p.debt ? ` · Restgæld ${kr(p.debt)}` : ''}</small></span><b>{p.value ? kr(p.value - p.debt) : '–'}</b></li>)}</ul>
        )}
      </div>

      <div className="panel">
        <h2>Øvrige aktiver og gæld</h2>
        {plutoAt && <p className="muted">Pluto-beholdninger opdateres automatisk hver morgen. Seneste opdatering: {fmtAt(plutoAt)}.</p>}
        {priced.length === 0 ? <div className="empty"><b>Ingen poster endnu</b>Tilføj aktier, fonde, krypto, kontanter eller gæld herunder.</div> : GROUPS.map((g) => {
          const rows = priced.filter((a) => g.kinds.includes(a.kind));
          if (!rows.length) return null;
          const sum = rows.reduce((t, a) => t + (a.kind === 'debt' ? -(a.val ?? 0) : (a.val ?? 0)), 0);
          return (
            <section key={g.id} id={`formue-${g.id}`} style={{ marginBottom: 20 }}>
              <h3 style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span>{g.title}</span><span>{kr(sum)}{assetSum ? <small className="muted"> · {Math.round((sum / assetSum) * 100)} %</small> : null}</span></h3>
              <div className="table-wrap"><table className="t">
                <thead><tr>{g.kinds.length > 1 && <th>Type</th>}<th>Navn</th><th>Antal</th><th>Værdi</th><th>Kilde</th><th /></tr></thead>
                <tbody>{rows.map((a) => (
                  <tr key={a.id}>
                    {g.kinds.length > 1 && <td>{KIND[a.kind]}</td>}<td>{a.name}{a.symbol ? ` (${a.symbol})` : ''}</td><td>{a.quantity != null ? num(Number(a.quantity)) : '–'}</td>
                    <td>{a.val != null ? `${a.kind === 'debt' ? '−' : ''}${kr(a.val)}` : '–'}</td>
                    <td>{a.source === 'pluto' ? `Pluto ${fmtAt(a.created_at)}` : a.isLive ? `Live kurs (CoinGecko${live?.at ? `, ${new Date(live.at).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })}` : ''})` : `Selvindtastet ${dkDate(a.as_of)}`}</td>
                    <td>{a.source === 'pluto' ? <small className="muted">Auto</small> : <form action={deleteAsset}><input type="hidden" name="id" value={a.id} /><ConfirmButton className="btn ghost" formAction={deleteAsset} message="Slet posten?">Slet</ConfirmButton></form>}</td>
                  </tr>))}</tbody>
              </table></div>
            </section>
          );
        })}
        {live === null && list.some((a) => a.kind === 'crypto') && <p className="muted">Kryptokurser kunne ikke hentes lige nu. Poster uden egen værdi er ikke med i summen.</p>}
      </div>

      <div className="panel">
        <h2>Tilføj post</h2>
        <form action={addAsset}>
          <div className="field-row three">
            <label className="fld">Type<select name="kind" defaultValue="stock">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="fld">Navn<input name="name" required placeholder="Fx Novo Nordisk, Bitcoin, Lønkonto" /></label>
            <label className="fld">Symbol <small>Krypto: fx BTC, ETH</small><input name="symbol" maxLength={12} /></label>
          </div>
          <div className="field-row three">
            <label className="fld">Antal <small>Krypto: påkrævet</small><input name="quantity" inputMode="decimal" /></label>
            <label className="fld">Værdi i kr. <small>Øvrige: påkrævet</small><input name="value" inputMode="decimal" /></label>
            <label className="fld">Værdi pr. dato<input name="as_of" type="date" /></label>
          </div>
          <button className="btn" type="submit">Tilføj</button>
        </form>
        <details style={{ marginTop: 16 }}>
          <summary className="muted">Importér flere (indsæt fra regneark eller mægler)</summary>
          <form action={importCsv}>
            <p className="muted">Én post pr. linje: <code>type;navn;antal;værdi i kr.;symbol</code>. Typer: aktie, fond, krypto, konto, pension, andet, gæld. Eksempel: <code>krypto;Bitcoin;0,25;;BTC</code></p>
            <textarea name="csv" rows={6} style={{ width: '100%' }} />
            <button className="btn ghost" type="submit">Importér</button>
          </form>
        </details>
      </div>
    </>
  );
}
