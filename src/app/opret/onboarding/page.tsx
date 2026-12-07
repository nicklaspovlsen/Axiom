import Link from 'next/link';
import { redirect } from 'next/navigation';
import PublicShell from '@/components/PublicShell';
import AddressField from '@/components/AddressField';
import { getSession } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { kr } from '@/lib/format';
import { step1, step2, step3, step4, step5, finish } from './actions';

export const metadata = { title: 'Onboarding' };
export const dynamic = 'force-dynamic';

const TITLES = ['Dig', 'Din bolig', 'Boligøkonomi', 'Forsikringer', 'Dine mål', 'Medlemsbetaling'];
const GOALS: [string, string][] = [
  ['reduce_costs', 'Reducere mine boligudgifter'], ['increase_value', 'Øge min boligs værdi'], ['considering_sale', 'Overvejer at sælge'],
  ['considering_buy', 'Overvejer at købe en ny bolig'], ['renovate', 'Ønsker at renovere'], ['market_insight', 'Løbende markedsindsigt'], ['optimize_finance', 'Optimere min finansiering'],
];

function Nav({ n }: { n: number }) {
  return (
    <div className="wiz-actions">
      <span>{n > 1 && <Link className="btn ghost" href={`/opret/onboarding?trin=${n - 1}`}>Tilbage</Link>}</span>
      <span style={{ display: 'flex', gap: 12 }}>
        {n < 6 && <Link className="link-quiet" href={`/opret/onboarding?trin=${n + 1}`} style={{ alignSelf: 'center' }}>Spring over</Link>}
        <button className="btn" type="submit">{n === 6 ? 'Afslut' : 'Gem og fortsæt'}</button>
      </span>
    </div>
  );
}

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ trin?: string; fejl?: string; plan?: string }> }) {
  const sp = await searchParams;
  const s = await getSession();
  if (!s) redirect('/login');
  if (s.onboardingCompleted) redirect('/app');
  const sb = await supabaseServer();
  const n = Math.min(6, Math.max(1, Number(sp.trin) || 1));
  const { data: { user } } = await sb.auth.getUser();
  const pend = (user?.user_metadata as { pending_address?: { text: string; id: string | null; husnummer: string | null } } | undefined)?.pending_address;
  const { data: profile } = await sb.from('profiles').select('full_name, phone').eq('id', s.userId).single();
  const { data: prop } = await sb.from('properties').select('*').eq('member_id', s.memberId).eq('is_primary', true).limit(1).maybeSingle();

  let plan: { id: string; name: string; price_amount: number; billing_interval: string; stripe_price_id: string | null } | null = null;
  if (n === 6) {
    const q = sb.from('membership_plans').select('id, name, price_amount, billing_interval, stripe_price_id').eq('is_active', true).eq('is_public', true);
    const { data } = sp.plan ? await q.eq('id', sp.plan).limit(1) : await q.order('sort_order').limit(1);
    plan = data?.[0] ?? null;
  }
  const stripeReady = Boolean(env.stripeSecret && plan?.stripe_price_id);

  return (
    <PublicShell>
      <div className="wiz">
        <div className="steps" aria-hidden>{TITLES.map((_, i) => <span key={i} className={i < n ? 'on' : ''} />)}</div>
        <p className="muted">Trin {n} af 6</p>
        <h1>{TITLES[n - 1]}</h1>

        {n === 1 && (
          <form action={step1}>
            {sp.fejl === 'samtykke' && <div className="err" role="alert">Du skal acceptere medlemsbetingelserne og privatlivspolitikken for at fortsætte.</div>}
            <label className="fld">Navn<input name="full_name" defaultValue={profile?.full_name ?? ''} required /></label>
            <label className="fld">Telefonnummer <small>Valgfrit</small><input name="phone" type="tel" defaultValue={profile?.phone ?? ''} /></label>
            <p className="muted" style={{ fontSize: '.9rem' }}>E-mail: {s.email}</p>
            <label className="check"><input type="checkbox" name="terms" /> <span>Jeg accepterer <Link href="/juridisk/medlemsbetingelser" target="_blank">medlemsbetingelserne</Link> (udkast).</span></label>
            <label className="check"><input type="checkbox" name="privacy" /> <span>Jeg har læst <Link href="/juridisk/privatlivspolitik" target="_blank">privatlivspolitikken</Link> (udkast).</span></label>
            <label className="check"><input type="checkbox" name="ai" /> <span>AXIOM AI må bruge mine boligoplysninger til at svare på mine spørgsmål. Valgfrit, og kan trækkes tilbage.</span></label>
            <label className="check"><input type="checkbox" name="marketing" /> <span>Jeg vil gerne modtage markedsopdateringer og nyheder. Valgfrit.</span></label>
            <Nav n={1} />
          </form>
        )}

        {n === 2 && (
          <form action={step2}>
            <p className="muted">Alt på denne side er valgfrit. Du kan tilføje det senere under Min bolig.</p>
            <AddressField defaultValue={prop?.address ?? pend?.text ?? ''} initial={!prop && pend ? pend : undefined} />
            <div className="field-row">
              <label className="fld">Boligtype<select name="property_type" defaultValue={prop?.property_type ?? ''}><option value="">Vælg</option><option value="ejerlejlighed">Ejerlejlighed</option><option value="villa">Villa</option><option value="raekkehus">Rækkehus</option><option value="andelsbolig">Andelsbolig</option><option value="fritidshus">Fritidshus</option><option value="andet">Andet</option></select></label>
              <label className="fld">Boligens stand<select name="condition" defaultValue={prop?.condition ?? ''}><option value="">Vælg</option><option value="daarlig">Dårlig</option><option value="middel">Middel</option><option value="god">God</option><option value="meget_god">Meget god</option></select></label>
            </div>
            <div className="field-row three">
              <label className="fld">Boligareal (m²)<input name="area_m2" inputMode="decimal" defaultValue={prop?.area_m2 ?? ''} /></label>
              <label className="fld">Værelser<input name="rooms" inputMode="decimal" defaultValue={prop?.rooms ?? ''} /></label>
              <label className="fld">Købsdato<input name="purchase_date" type="date" defaultValue={prop?.purchase_date ?? ''} /></label>
            </div>
            <label className="fld">Oprindelig købspris (kr.)<input name="purchase_price" inputMode="numeric" defaultValue={prop?.purchase_price ? Math.round(prop.purchase_price / 100) : ''} /></label>
            <label className="fld">Renoveringer <small>Fx “Nyt badeværelse 2021”</small><textarea name="renovations" rows={3} /></label>
            <Nav n={2} />
          </form>
        )}

        {n === 3 && (
          <form action={step3}>
            <p className="muted">Du kan tilføje flere lån senere. {prop ? '' : 'Tilføj først din bolig i trin 2, hvis du vil gemme et lån.'}</p>
            <div className="field-row">
              <label className="fld">Långiver<input name="lender" /></label>
              <label className="fld">Type<select name="lender_kind" defaultValue=""><option value="">Vælg</option><option value="bank">Bank</option><option value="realkredit">Realkredit</option></select></label>
            </div>
            <div className="field-row">
              <label className="fld">Restgæld (kr.)<input name="balance" inputMode="numeric" /></label>
              <label className="fld">Lånetype<input name="loan_type" placeholder="Fx fastforrentet, F5" /></label>
            </div>
            <div className="field-row">
              <label className="fld">Rentesats (%)<input name="interest_rate" inputMode="decimal" /></label>
              <label className="fld">Månedlig ydelse (kr.)<input name="monthly_payment" inputMode="numeric" /></label>
            </div>
            <Nav n={3} />
          </form>
        )}

        {n === 4 && (
          <form action={step4}>
            <p className="muted">Policer kan uploades senere i dokumentcenteret. {prop ? '' : 'Tilføj først din bolig i trin 2, hvis du vil gemme en police.'}</p>
            <label className="fld">Forsikringsselskab<input name="insurer" /></label>
            <div className="field-row">
              <label className="fld">Forsikringstype<input name="policy_type" placeholder="Fx husforsikring" /></label>
              <label className="fld">Årlig udgift (kr.)<input name="annual_premium" inputMode="numeric" /></label>
            </div>
            <Nav n={4} />
          </form>
        )}

        {n === 5 && (
          <form action={step5}>
            <p className="muted">Vælg det, der passer. Det styrer, hvilke anbefalinger du ser først.</p>
            {GOALS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" name="goals" value={k} /> <span>{l}</span></label>)}
            <Nav n={5} />
          </form>
        )}

        {n === 6 && (
          <form action={finish}>
            {plan ? (
              <div className="price-box" style={{ marginBottom: 16 }}>
                <p className="muted" style={{ marginBottom: 6 }}>{plan.name}</p>
                <div className="amount">{kr(plan.price_amount)}<span> / {plan.billing_interval === 'year' ? 'år' : 'måned'}</span></div>
                <p className="muted">Inklusive moms</p>
              </div>
            ) : <div className="empty"><b>Ingen aktiv medlemsplan</b>En plan skal oprettes i administrationspanelet.</div>}
            {!stripeReady && <div className="banner">Betaling er ikke aktiveret endnu (Stripe er ikke konfigureret, eller planen mangler et Stripe-prisnummer). Du kan afslutte onboarding nu. Dit medlemskab aktiveres, når betaling er sat op.</div>}
            {plan && <input type="hidden" name="plan_id" value={plan.id} />}
            {stripeReady && <input type="hidden" name="pay" value="1" />}
            <div className="wiz-actions">
              <Link className="btn ghost" href="/opret/onboarding?trin=5">Tilbage</Link>
              <button className="btn" type="submit">{stripeReady ? 'Gå til betaling' : 'Afslut onboarding'}</button>
            </div>
          </form>
        )}
      </div>
    </PublicShell>
  );
}
