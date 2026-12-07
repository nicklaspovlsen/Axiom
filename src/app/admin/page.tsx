import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, num, pct } from '@/lib/format';
import { fetchAll } from './_core/fetch-all';

export const dynamic = 'force-dynamic';

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="metric"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>;
}

export default async function AdminOverview() {
  await requireAdmin();
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();

  const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const r = await q; return r.error ? null : (r.count ?? 0);
  };
  const head = { count: 'exact' as const, head: true };

  const [total, active, newMembers, canceledTotal, canceled30, activeAtStart, failed30] = await Promise.all([
    count(sb.from('members').select('id', head)),
    count(sb.from('members').select('id', head).eq('status', 'active')),
    count(sb.from('members').select('id', head).gte('joined_at', since)),
    count(sb.from('members').select('id', head).eq('status', 'canceled')),
    // opsagte i perioden blandt dem, der var medlem ved periodens start
    count(sb.from('members').select('id', head).lte('joined_at', since).gte('canceled_at', since)),
    // medlemmer der var aktive ved periodens start: tilmeldt før start og ikke opsagt før start
    count(sb.from('members').select('id', head).lte('joined_at', since).or(`canceled_at.is.null,canceled_at.gte.${since}`)),
    count(sb.from('payments').select('id', head).eq('status', 'failed').gte('created_at', since)),
  ]);

  const subs = await fetchAll<{ status: string; plan_id: string | null; membership_plans: { price_amount: number; billing_interval: string } | null }>(
    (from, to) => sb.from('subscriptions').select('status, plan_id, membership_plans(price_amount, billing_interval)').in('status', ['active', 'trialing']).range(from, to),
  );
  const withPlan = subs.rows.filter((s) => s.membership_plans);
  const withoutPlan = subs.rows.length - withPlan.length;
  const mrrOre = withPlan.reduce((sum, s) => {
    const p = s.membership_plans!;
    return sum + (p.billing_interval === 'year' ? p.price_amount / 12 : p.price_amount);
  }, 0);
  const arrOre = mrrOre * 12;

  const churn = activeAtStart && activeAtStart > 0 && canceled30 != null ? (canceled30 / activeAtStart) * 100 : null;
  const arpuOre = withPlan.length > 0 ? mrrOre / withPlan.length : null;
  const ltvOre = churn != null && churn > 0 && arpuOre != null ? arpuOre / (churn / 100) : null;
  const val = (n: number | null) => (n == null ? 'Fejl ved opslag' : num(n));

  return (
    <>
      <div className="banner">Tallene er beregnet ud fra medlemmer, abonnementer og betalinger i databasen. Beløb er inkl. moms, som planernes priser er registreret. Perioden &quot;30 dage&quot; er de seneste 30 dage fra nu.</div>
      {subs.error && <div className="err">Abonnementer kunne ikke hentes fuldstændigt: {subs.error}. MRR og ARR kan være for lave.</div>}

      <div className="panel">
        <h2>Medlemmer</h2>
        <div className="grid3">
          <Metric label="Medlemmer i alt" value={val(total)} />
          <Metric label="Aktive medlemmer" value={val(active)} note="Medlemsstatus = aktiv" />
          <Metric label="Nye seneste 30 dage" value={val(newMembers)} note="Tilmeldingsdato (joined_at) i perioden" />
          <Metric label="Opsagte i alt" value={val(canceledTotal)} note="Medlemsstatus = opsagt" />
          <Metric label="Opsagt seneste 30 dage" value={val(canceled30)} note="Blandt medlemmer tilmeldt før periodens start" />
        </div>
      </div>

      <div className="panel">
        <h2>Indtægt og fastholdelse</h2>
        <div className="grid3">
          <Metric label="MRR" value={kr(Math.round(mrrOre))} note={`Sum af planpriser for ${withPlan.length} aktive/prøve-abonnementer; årsplaner / 12`} />
          <Metric label="ARR" value={kr(Math.round(arrOre))} note="MRR × 12" />
          <Metric label="Betalingsfejl seneste 30 dage" value={val(failed30)} note="Betalinger med status mislykket" />
          <Metric label="Churn seneste 30 dage (tilnærmelse)" value={churn == null ? 'Kan ikke beregnes' : pct(churn)}
            note={churn == null ? 'Ingen medlemmer med tilmeldingsdato før periodens start' : `${canceled30} opsagte / ${activeAtStart} medlemmer ved periodens start. Tilnærmelse: bygger på joined_at og canceled_at, ikke på en historik over statusskift.`} />
          <Metric label="CAC" value="Kan ikke beregnes" note="Mangler data om marketingomkostninger." />
          <Metric label="LTV" value={ltvOre == null ? 'Utilstrækkeligt datagrundlag' : kr(Math.round(ltvOre))}
            note={ltvOre == null ? 'Kræver churn større end 0 og mindst ét abonnement med plan.' : 'Tilnærmelse: ARPU (MRR / abonnementer) divideret med månedlig churn.'} />
        </div>
        {withoutPlan > 0 && <p className="admin-core-note">{withoutPlan} aktive/prøve-abonnementer har ingen tilknyttet plan og er ikke med i MRR.</p>}
      </div>
    </>
  );
}
