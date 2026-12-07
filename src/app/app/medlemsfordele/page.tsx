import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getSetting } from '@/lib/settings';
import { kr, dkDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

const BENEFIT_STATUS: Record<string, string> = { earned: 'Optjent', used: 'Brugt', expired: 'Udløbet' };

function wholeMonthsSince(from: string | null): number | null {
  if (!from) return null;
  const a = new Date(from);
  const b = new Date();
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return Math.max(0, m);
}

export default async function MedlemsfordelePage() {
  const s = await requireMember();
  const sb = await supabaseServer();

  const [{ data: member }, { data: payments }, { data: savings }, { data: benefits }, saleTerms, loyalty] = await Promise.all([
    sb.from('members').select('joined_at').eq('id', s.memberId).maybeSingle(),
    sb.from('payments').select('amount').eq('member_id', s.memberId).eq('status', 'succeeded'),
    sb.from('savings').select('id, kind, category, annual_amount, description, verified_at, evidence_document_id').eq('member_id', s.memberId).order('created_at', { ascending: false }),
    sb.from('loyalty_benefits').select('id, title, status, earned_at').eq('member_id', s.memberId).order('earned_at', { ascending: false }),
    getSetting<{ approved?: boolean; text?: string }>('sale.terms', { approved: false, text: '' }),
    getSetting<{ configured?: boolean }>('loyalty.model', { configured: false }),
  ]);

  const months = wholeMonthsSince(member?.joined_at ?? null);
  const paid = (payments ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
  const realized = (savings ?? []).filter((x) => x.kind === 'realized');
  const potential = (savings ?? []).filter((x) => x.kind === 'potential');
  const realizedSum = realized.reduce((sum, x) => sum + Number(x.annual_amount), 0);
  const potentialSum = potential.reduce((sum, x) => sum + Number(x.annual_amount), 0);

  return (
    <>
      <h1>AXIOM Rewards</h1>
      <p className="sub">Dit medlemsforløb, dine besparelser og de fordele, du har optjent.</p>

      {!loyalty?.configured && (
        <div className="banner">Optjeningsmodellen er endnu ikke fastlagt. Der optjenes derfor ingen fordele automatisk, og intet på denne side er et løfte om fremtidige fordele.</div>
      )}

      <div className="grid3">
        <div className="metric panel">
          <span>Anciennitet</span>
          <b>{months == null ? 'Ikke startet' : `${months} ${months === 1 ? 'måned' : 'måneder'}`}</b>
          <small>{member?.joined_at ? `Medlem siden ${dkDate(member.joined_at)}` : 'Medlemskabet starter, når første betaling eller prøveperiode er bekræftet.'}</small>
        </div>
        <div className="metric panel">
          <span>Samlede medlemsbetalinger</span>
          <b>{kr(paid)}</b>
          <small>Summen af gennemførte betalinger.</small>
        </div>
        <div className="metric panel">
          <span>Optjente fordele</span>
          <b>{(benefits ?? []).length}</b>
          <small>Registreret på din konto.</small>
        </div>
      </div>

      <div className="panel">
        <h2>Dokumenterede realiserede besparelser</h2>
        <p className="sub">Kun besparelser, der er dokumenteret og verificeret af AXIOM-personale. Beløb pr. år.</p>
        {realized.length === 0 ? (
          <div className="empty"><b>Ingen dokumenterede besparelser endnu</b>Når en besparelse er dokumenteret og verificeret, vises den her.</div>
        ) : (
          <>
            <div className="metric"><span>I alt pr. år <span className="tag fact">dokumenteret</span></span><b>{kr(realizedSum)}</b></div>
            <ul className="list">
              {realized.map((x) => (
                <li key={x.id}>
                  <div><b>{x.description ?? x.category}</b><br /><small className="muted">Kategori: {x.category}{x.verified_at ? ` · verificeret ${dkDate(x.verified_at)}` : ''}</small></div>
                  <div>{kr(Number(x.annual_amount))} <span className="tag fact">dokumenteret</span></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Estimerede potentielle besparelser</h2>
        <p className="sub">Estimat, ikke realiseret. Beløbene er mulige besparelser, ikke penge, du har sparet, og de lægges aldrig sammen med de dokumenterede.</p>
        {potential.length === 0 ? (
          <div className="empty"><b>Ingen estimater endnu</b>Der er ikke registreret potentielle besparelser på din konto.</div>
        ) : (
          <>
            <div className="metric"><span>I alt pr. år <span className="tag est">estimat, ikke realiseret</span></span><b>{kr(potentialSum)}</b></div>
            <ul className="list">
              {potential.map((x) => (
                <li key={x.id}>
                  <div><b>{x.description ?? x.category}</b><br /><small className="muted">Kategori: {x.category}</small></div>
                  <div>{kr(Number(x.annual_amount))} <span className="tag est">estimat, ikke realiseret</span></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Dine fordele</h2>
        {(benefits ?? []).length === 0 ? (
          <div className="empty"><b>Ingen fordele registreret</b>Fordele vises her, når de er tildelt din konto.</div>
        ) : (
          <ul className="list">
            {(benefits ?? []).map((b) => (
              <li key={b.id}>
                <div><b>{b.title}</b><br /><small className="muted">Optjent {dkDate(b.earned_at)}</small></div>
                <span className={`tag ${b.status === 'earned' ? 'active' : 'off'}`}>{BENEFIT_STATUS[b.status] ?? b.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel">
        <h2>Betingelser for salærfrit salg</h2>
        {saleTerms?.approved ? (
          <p style={{ whiteSpace: 'pre-wrap' }}>{saleTerms.text}</p>
        ) : (
          <p>Betingelserne er ikke endelige, og der gives ingen garanti.</p>
        )}
      </div>

      <Link className="btn ghost" href="/app/marketplace">Se AXIOM Marketplace</Link>
    </>
  );
}
