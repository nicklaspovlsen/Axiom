import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { FlashMessage, readFlash } from '../_shared';
import { saveLoyalty, saveSaleTerms } from './actions';

export const dynamic = 'force-dynamic';

interface Tier { months: number; discount_percent: number; label: string }
interface Setting { key: string; value: unknown; updated_at: string }

export default async function LoyalitetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();
  const { data } = await sb.from('admin_settings').select('key, value, updated_at').in('key', ['loyalty.model', 'sale.terms']);
  const rows = (data ?? []) as Setting[];
  const loy = rows.find((r) => r.key === 'loyalty.model');
  const sale = rows.find((r) => r.key === 'sale.terms');
  const model = (loy?.value ?? {}) as { configured?: boolean; tiers?: Tier[] };
  const terms = (sale?.value ?? {}) as { approved?: boolean; text?: string };
  const tiers: (Tier | null)[] = [...(model.tiers ?? []), null, null, null];

  return (
    <>
      <h1>Loyalitet og salgsvilkår</h1>
      <p className="sub">Anciennitetsmodel og vilkår for salærfrit salg. Intet vises for medlemmer, før det er markeret som konfigureret/godkendt.</p>
      <div className="banner"><b>Må ikke aktiveres, før modellen er juridisk og kommercielt godkendt.</b></div>
      <FlashMessage flash={flash} />

      <div className="panel">
        <h2>Loyalitetsmodel <span className={`tag ${model.configured ? 'active' : 'off'}`}>{model.configured ? 'Konfigureret' : 'Ikke konfigureret'}</span></h2>
        <form action={saveLoyalty}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Betegnelse</th><th>Medlem i (måneder)</th><th>Rabat (%)</th></tr></thead>
              <tbody>
                {tiers.map((t, i) => (
                  <tr key={i}>
                    <td><input name="t_label" defaultValue={t?.label ?? ''} aria-label={`Betegnelse trin ${i + 1}`} style={{ width: '100%' }} /></td>
                    <td><input name="t_months" type="number" min={1} step={1} defaultValue={t?.months ?? ''} aria-label={`Måneder trin ${i + 1}`} /></td>
                    <td><input name="t_discount" inputMode="decimal" defaultValue={t ? String(t.discount_percent).replace('.', ',') : ''} aria-label={`Rabat trin ${i + 1}`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sub" style={{ marginTop: 12 }}>Tomme rækker ignoreres. Gem igen for at få flere tomme rækker.</p>
          <label className="check"><input type="checkbox" name="configured" defaultChecked={Boolean(model.configured)} /> Modellen er konfigureret og juridisk/kommercielt godkendt</label>
          <button className="btn small" type="submit">Gem loyalitetsmodel</button>
          {loy && <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>Senest ændret {dkDate(loy.updated_at)}.</p>}
        </form>
      </div>

      <div className="panel">
        <h2>Salgsvilkår (salærfrit salg) <span className={`tag ${terms.approved ? 'active' : 'off'}`}>{terms.approved ? 'Godkendt' : 'Ikke godkendt'}</span></h2>
        <form action={saveSaleTerms}>
          <label className="fld">Vilkårstekst<textarea name="text" rows={8} defaultValue={terms.text ?? ''} /></label>
          <label className="check"><input type="checkbox" name="approved" defaultChecked={Boolean(terms.approved)} /> Vilkårene er juridisk og kommercielt godkendt</label>
          <button className="btn small" type="submit">Gem salgsvilkår</button>
          {sale && <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>Senest ændret {dkDate(sale.updated_at)}.</p>}
        </form>
      </div>
    </>
  );
}
