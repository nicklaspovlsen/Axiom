import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import { derivedRecommendations } from '@/lib/recommendations';
import { kr, dkDate, pct } from '@/lib/format';

export const metadata = { title: 'Overblik' };

const KIND: Record<string, string> = { automatic: 'Automatisk estimat', professional: 'Vurdering fra ejendomsmægler', manual: 'Eget skøn' };

export default async function Overblik({ searchParams }: { searchParams: Promise<{ betaling?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  // Boligen og de medlemsbaserede opslag hentes samtidig; kun værdi/lån/police afhænger af boligens id.
  const propP = primaryProperty(sb, s.memberId);
  const rest = Promise.all([
    sb.from('recommendations').select('id, title, body, created_at').eq('member_id', s.memberId).in('status', ['new', 'seen']).order('created_at', { ascending: false }).limit(10),
    sb.from('savings').select('kind, annual_amount').eq('member_id', s.memberId),
    sb.from('payments').select('amount').eq('member_id', s.memberId).eq('status', 'succeeded'),
    sb.from('loyalty_benefits').select('id').eq('member_id', s.memberId).eq('status', 'earned'),
    sb.from('members').select('goals, joined_at').eq('id', s.memberId).single(),
  ]);
  const prop = await propP;
  const pid = prop?.id;
  const [vals, loans, pols] = await Promise.all([
    pid ? sb.from('property_valuations').select('*').eq('property_id', pid).order('valuation_date', { ascending: false }).order('created_at', { ascending: false }).limit(20) : { data: [] },
    pid ? sb.from('mortgage_loans').select('lender, balance, monthly_payment').eq('property_id', pid) : { data: [] },
    pid ? sb.from('insurance_policies').select('insurer, annual_premium, renewal_date').eq('property_id', pid) : { data: [] },
  ]);
  const [recs, sav, pays, ben, member] = await rest;
  const latest = vals.data?.[0] as { estimate: number; low: number | null; high: number | null; kind: string; source: string; valuation_date: string } | undefined;
  const debt = (loans.data ?? []).reduce((a: number, l: { balance: number | null }) => a + (l.balance ?? 0), 0);
  const hasDebt = (loans.data ?? []).some((l: { balance: number | null }) => l.balance != null);
  const equity = latest && hasDebt ? latest.estimate - debt : null;
  const change = latest && prop?.purchase_price ? ((latest.estimate - prop.purchase_price) / prop.purchase_price) * 100 : null;
  const monthlyLoan = (loans.data ?? []).reduce((a: number, l: { monthly_payment: number | null }) => a + (l.monthly_payment ?? 0), 0);
  const monthlyIns = (pols.data ?? []).reduce((a: number, p: { annual_premium: number | null }) => a + (p.annual_premium ?? 0), 0) / 12;
  const realized = (sav.data ?? []).filter((x: { kind: string }) => x.kind === 'realized').reduce((a: number, x: { annual_amount: number }) => a + x.annual_amount, 0);
  const potential = (sav.data ?? []).filter((x: { kind: string }) => x.kind === 'potential').reduce((a: number, x: { annual_amount: number }) => a + x.annual_amount, 0);
  const paid = (pays.data ?? []).reduce((a: number, p: { amount: number }) => a + p.amount, 0);
  const derived = derivedRecommendations({
    property: prop ? { id: prop.id } : null, valuations: vals.data?.length ?? 0,
    loans: (loans.data ?? []) as never, policies: (pols.data ?? []) as never, goals: (member.data?.goals as string[]) ?? [],
  });

  return (
    <>
      <h1>{s.fullName ? `Velkommen, ${s.fullName.split(' ')[0]}` : 'Velkommen'}</h1>
      <p className="sub">{prop ? prop.address : 'Din boligprofil er tom.'}</p>
      {sp.betaling === 'ok' && <div className="ok">Tak. Din betaling er modtaget. Dit medlemskab aktiveres, når betalingen er bekræftet.</div>}
      {sp.betaling === 'afbrudt' && <div className="banner">Betalingen blev afbrudt. Dit medlemskab er ikke aktiveret.</div>}

      {!prop && <div className="empty" style={{ marginBottom: 24 }}><b>Start med din bolig</b>Tilføj adresse og grunddata under <Link href="/app/bolig">Min bolig</Link>, så kan AXIOM vise værdi, friværdi og anbefalinger.</div>}

      <div className="grid3" style={{ marginBottom: 24 }}>
        <div className="metric"><span>Estimeret værdi</span><b>{latest ? kr(latest.estimate) : '–'}</b>
          <small>{latest ? `${KIND[latest.kind]} · ${dkDate(latest.valuation_date)}${latest.low && latest.high ? ` · interval ${kr(latest.low)}–${kr(latest.high)}` : ''}` : 'Ingen vurdering registreret'}</small></div>
        <div className="metric"><span>Friværdi</span><b>{equity != null ? kr(equity) : '–'}</b><small>{equity != null ? 'Værdi minus registreret restgæld' : 'Kræver vurdering og registreret restgæld'}</small></div>
        <div className="metric"><span>Værdiudvikling siden køb</span><b>{change != null ? pct(change) : '–'}</b><small>{change != null ? `Købspris ${kr(prop?.purchase_price)}` : 'Kræver købspris og vurdering'}</small></div>
      </div>

      <div className="grid2">
        <div className="panel">
          <h2>Min boligøkonomi</h2>
          <ul className="list">
            <li><span>Finansiering pr. måned</span><b>{monthlyLoan ? kr(monthlyLoan) : 'Ikke registreret'}</b></li>
            <li><span>Forsikring pr. måned</span><b>{monthlyIns ? kr(monthlyIns) : 'Ikke registreret'}</b></li>
            <li><span>Ejerudgifter pr. måned</span><b>{prop?.monthly_owner_cost ? kr(prop.monthly_owner_cost) : 'Ikke oplyst'}</b></li>
            <li><span>Energi pr. måned</span><b>{prop?.monthly_energy_cost ? kr(prop.monthly_energy_cost) : 'Ikke oplyst'}</b></li>
          </ul>
        </div>
        <div className="panel">
          <h2>Min AXIOM-værdi</h2>
          <ul className="list">
            <li><span>Dokumenterede realiserede besparelser <span className="tag fact">Dokumenteret</span></span><b>{kr(realized)}</b></li>
            <li><span>Estimerede potentielle besparelser <span className="tag est">Estimat</span></span><b>{kr(potential)}</b></li>
            <li><span>Optjente salgsfordele</span><b>{ben.data?.length ?? 0}</b></li>
            <li><span>Samlede medlemsbetalinger</span><b>{kr(paid)}</b></li>
          </ul>
          <p className="muted" style={{ fontSize: '.85rem', marginBottom: 0 }}>Potentielle besparelser er estimater og er ikke realiseret.</p>
        </div>
      </div>

      <div className="panel">
        <h2>Mine anbefalinger</h2>
        {derived.length === 0 && (recs.data ?? []).length === 0 && <div className="empty"><b>Ingen anbefalinger lige nu</b>Anbefalinger bygger på det, du har registreret.</div>}
        <ul className="list">
          {(recs.data ?? []).map((r: { id: string; title: string; body: string | null }) => (
            <li key={r.id}><span><b>{r.title}</b><br />{r.body}</span><span className="tag rec">Fra rådgiver</span></li>
          ))}
          {derived.map((r) => (
            <li key={r.key}><span><b>{r.title}</b><br /><span className="muted">{r.body}</span></span><Link className="btn ghost small" href={r.href}>Åbn</Link></li>
          ))}
        </ul>
      </div>
    </>
  );
}
