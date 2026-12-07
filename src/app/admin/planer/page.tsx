import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr } from '@/lib/format';
import { FlashMessage, readFlash } from '../_shared';
import { savePlan, deletePlan } from './actions';

export const dynamic = 'force-dynamic';

interface Plan {
  id: string; name: string; description: string | null; price_amount: number; billing_interval: 'month' | 'year';
  trial_days: number; features: unknown; stripe_price_id: string | null; is_active: boolean; is_public: boolean; sort_order: number;
}

function PlanForm({ p }: { p?: Plan }) {
  const feats = Array.isArray(p?.features) ? (p!.features as unknown[]).map(String).join('\n') : '';
  return (
    <form action={savePlan}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="field-row">
        <label className="fld">Navn<input name="name" defaultValue={p?.name ?? ''} required /></label>
        <label className="fld">Sortering<input name="sort_order" type="number" step="1" defaultValue={p?.sort_order ?? 0} /></label>
      </div>
      <label className="fld">Beskrivelse<textarea name="description" rows={2} defaultValue={p?.description ?? ''} /></label>
      <div className="field-row three">
        <label className="fld">Pris (kr., inkl. moms)<input name="price" inputMode="decimal" required defaultValue={p ? String(p.price_amount / 100).replace('.', ',') : ''} /></label>
        <label className="fld">Interval
          <select name="billing_interval" defaultValue={p?.billing_interval ?? 'month'}><option value="month">Månedlig</option><option value="year">Årlig</option></select>
        </label>
        <label className="fld">Prøveperiode (dage)<input name="trial_days" type="number" min={0} step={1} defaultValue={p?.trial_days ?? 0} /></label>
      </div>
      <label className="fld">Indhold (én linje pr. punkt)<textarea name="features" rows={5} defaultValue={feats} /></label>
      <label className="fld">Stripe price-id<input name="stripe_price_id" defaultValue={p?.stripe_price_id ?? ''} placeholder="price_..." /><small>Kræves for at planen kan sælges via Stripe.</small></label>
      <label className="check"><input type="checkbox" name="is_active" defaultChecked={p?.is_active ?? true} /> Aktiv</label>
      <label className="check"><input type="checkbox" name="is_public" defaultChecked={p?.is_public ?? true} /> Vises offentligt</label>
      <button className="btn small" type="submit">{p ? 'Gem plan' : 'Opret plan'}</button>
    </form>
  );
}

export default async function PlanerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();
  const { data } = await sb.from('membership_plans').select('*').order('sort_order').order('created_at');
  const plans = (data ?? []) as Plan[];

  return (
    <>
      <h1>Medlemsplaner</h1>
      <p className="sub">Priser og indhold ligger i databasen. Prisændringer logges med gammel og ny pris.</p>
      <div className="banner">Rabatkoder håndteres i Stripe (promotion codes er slået til i checkout). Kampagnepriser oprettes som ekstra planer med eget Stripe price-id. Ændring af prisen her ændrer ikke prisen i Stripe: opret en ny pris i Stripe og indsæt dens id.</div>
      <FlashMessage flash={flash} />

      <div className="panel">
        <h2>Ny plan</h2>
        <PlanForm />
      </div>

      <div className="panel">
        <h2>Eksisterende planer</h2>
        {plans.length === 0 && <div className="empty"><b>Ingen planer</b>Opret en plan ovenfor.</div>}
        {plans.map((p) => (
          <details key={p.id} className="adm-details" style={{ borderTop: '1px solid var(--line)', padding: '14px 0' }}>
            <summary>
              <b>{p.name}</b> · {kr(p.price_amount)} / {p.billing_interval === 'year' ? 'år' : 'md.'}{' '}
              <span className={`tag ${p.is_active ? 'active' : 'off'}`}>{p.is_active ? 'Aktiv' : 'Inaktiv'}</span>{' '}
              {!p.is_public && <span className="tag">Skjult</span>}{' '}
              {p.is_active && !p.stripe_price_id && <span className="tag pending">Mangler Stripe price-id</span>}
            </summary>
            <div style={{ marginTop: 16 }}>
              <PlanForm p={p} />
              <form action={deletePlan} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn small danger" type="submit">Slet plan</button>
              </form>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}
