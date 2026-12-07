import Link from 'next/link';
import { supabaseConfigured } from '@/lib/env';
import { supabaseServer } from '@/lib/supabase/server';
import { kr } from '@/lib/format';

export const metadata = { title: 'Medlemskab' };
export const dynamic = 'force-dynamic';

export default async function Medlemskab() {
  let plans: { id: string; name: string; description: string | null; price_amount: number; billing_interval: string; trial_days: number; features: string[] }[] = [];
  if (supabaseConfigured()) {
    const sb = await supabaseServer();
    const { data } = await sb.from('membership_plans').select('*').eq('is_active', true).eq('is_public', true).order('sort_order');
    plans = (data as typeof plans) ?? [];
  }
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Medlemskab</h1><p className="lede muted">Priser og indhold styres af AXIOM og kan ændres. Prisen gælder fra næste betalingsperiode.</p></div></div>
      <section>
        <div className="wrap">
          {plans.length === 0 ? (
            <div className="empty"><b>Ingen aktive medlemsplaner endnu</b>Planer oprettes af AXIOM i administrationspanelet.</div>
          ) : (
            <div className="grid2">
              {plans.map((p) => (
                <div className="price-box" key={p.id}>
                  <h2 style={{ fontSize: '1.6rem' }}>{p.name}</h2>
                  <div className="amount">{kr(p.price_amount)}<span> / {p.billing_interval === 'year' ? 'år' : 'måned'}</span></div>
                  <p className="muted">Inklusive moms{p.trial_days > 0 ? ` · ${p.trial_days} dages prøveperiode` : ''}</p>
                  {p.description && <p>{p.description}</p>}
                  <ul className="checks">{(p.features ?? []).map((f) => <li key={f}>{f}</li>)}</ul>
                  <Link className="btn" href={`/opret?plan=${p.id}`}>Vælg {p.name}</Link>
                </div>
              ))}
            </div>
          )}
          <p className="disclaimer">Se <Link href="/juridisk/medlemsbetingelser">medlemsbetingelserne</Link> og <Link href="/juridisk/handelsbetingelser">handelsbetingelserne</Link>. Betingelser for fordele ved boligsalg er ikke endelige og garanteres ikke.</p>
        </div>
      </section>
    </>
  );
}
