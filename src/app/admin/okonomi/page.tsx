import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate, num } from '@/lib/format';
import { PAY_STATUS, REFERRAL_STATUS, AGREEMENT_MODEL, tagClass } from '../_core/labels';
import { fetchAll } from '../_core/fetch-all';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */

export default async function FinancePage() {
  await requireAdmin();
  const sb = await supabaseServer();

  const [latest, failed, ok, refs, agrs] = await Promise.all([
    sb.from('payments').select('id, member_id, amount, status, paid_at, created_at, members(profiles(full_name))').order('created_at', { ascending: false }).limit(100),
    sb.from('payments').select('id, member_id, amount, status, created_at, members(profiles(full_name))').eq('status', 'failed').order('created_at', { ascending: false }).limit(100),
    fetchAll<{ amount: number; paid_at: string | null; created_at: string }>((f, t) => sb.from('payments').select('amount, paid_at, created_at').eq('status', 'succeeded').range(f, t)),
    fetchAll<{ status: string }>((f, t) => sb.from('partner_referrals').select('status').range(f, t)),
    fetchAll<{ model: string; status: string }>((f, t) => sb.from('partner_agreements').select('model, status').range(f, t)),
  ]);

  const byMonth = new Map<string, { sum: number; n: number }>();
  ok.rows.forEach((p) => {
    const key = (p.paid_at ?? p.created_at).slice(0, 7);
    const cur = byMonth.get(key) ?? { sum: 0, n: 0 };
    cur.sum += p.amount; cur.n += 1; byMonth.set(key, cur);
  });
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const monthLabel = (k: string) => new Intl.DateTimeFormat('da-DK', { month: 'long', year: 'numeric' }).format(new Date(`${k}-01T12:00:00Z`));

  const refCounts = new Map<string, number>();
  refs.rows.forEach((r) => refCounts.set(r.status, (refCounts.get(r.status) ?? 0) + 1));
  const modelCounts = new Map<string, number>();
  agrs.rows.forEach((a) => modelCounts.set(a.model, (modelCounts.get(a.model) ?? 0) + 1));

  const payTable = (rows: any[]) => rows.length === 0 ? <div className="empty"><b>Ingen betalinger</b></div> : (
    <div className="table-wrap"><table className="t">
      <thead><tr><th>Dato</th><th>Medlem</th><th>Beløb</th><th>Status</th></tr></thead>
      <tbody>{rows.map((p) => (
        <tr key={p.id}><td>{dkDate(p.paid_at ?? p.created_at)}</td>
          <td><Link href={`/admin/medlemmer/${p.member_id}`}>{p.members?.profiles?.full_name ?? '(uden navn)'}</Link></td>
          <td>{kr(p.amount)}</td><td><span className={`tag ${tagClass(p.status)}`}>{PAY_STATUS[p.status] ?? p.status}</span></td></tr>))}</tbody>
    </table></div>
  );

  return (
    <>
      <div className="banner">Tallene er beregnet ud fra betalinger, henvisninger og aftaler i databasen. Beløb er som registreret (inkl. moms).</div>
      {[ok, refs, agrs].map((r, i) => r.error && <div key={i} className="err">Data kunne ikke hentes fuldstændigt: {r.error}</div>)}

      <div className="panel">
        <h2>Abonnementsindtægt pr. måned</h2>
        {months.length === 0 ? <div className="empty"><b>Ingen gennemførte betalinger</b>Der er endnu ikke registreret betalinger med status gennemført.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Måned</th><th>Gennemførte betalinger</th><th>Sum</th></tr></thead>
            <tbody>{months.map(([k, v]) => <tr key={k}><td>{monthLabel(k)}</td><td>{num(v.n)}</td><td>{kr(v.sum)}</td></tr>)}</tbody>
          </table></div>
        )}
        <p className="admin-core-note">Beregnet som sum af betalinger med status gennemført, grupperet på betalingsdato (ellers oprettelsesdato). Refusioner er ikke fratrukket.</p>
      </div>

      <div className="grid2">
        <div className="panel">
          <h2>Henvisninger pr. status</h2>
          {refs.rows.length === 0 ? <div className="empty"><b>Ingen henvisninger</b></div> : (
            <table className="t"><tbody>{Object.entries(REFERRAL_STATUS).map(([k, v]) => <tr key={k}><td>{v}</td><td>{num(refCounts.get(k) ?? 0)}</td></tr>)}
              <tr><td><b>I alt</b></td><td><b>{num(refs.rows.length)}</b></td></tr></tbody></table>
          )}
        </div>
        <div className="panel">
          <h2>Partneraftaler pr. model</h2>
          {agrs.rows.length === 0 ? <div className="empty"><b>Ingen aftaler</b></div> : (
            <table className="t"><tbody>{Object.entries(AGREEMENT_MODEL).map(([k, v]) => <tr key={k}><td>{v}</td><td>{num(modelCounts.get(k) ?? 0)}</td></tr>)}
              <tr><td><b>I alt</b></td><td><b>{num(agrs.rows.length)}</b></td></tr></tbody></table>
          )}
          <p className="admin-core-note">Antal aftaler uanset status (kladde, aktiv, udløbet).</p>
        </div>
      </div>

      <div className="panel">
        <h2>Partnerindtægter, boligsalg og afregninger</h2>
        <div className="grid3">
          {['Partnerindtægter', 'Indtægter fra boligsalg', 'Udestående afregninger'].map((l) => (
            <div className="empty" key={l}><b>{l}</b>Registreres ikke endnu. Kræver afregningsdata.</div>
          ))}
        </div>
      </div>

      <div className="panel"><h2>Mislykkede betalinger</h2>{payTable(failed.data ?? [])}<p className="admin-core-note">Seneste 100 mislykkede betalinger.</p></div>
      <div className="panel"><h2>Seneste 100 betalinger</h2>{payTable(latest.data ?? [])}</div>
    </>
  );
}
