import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import AddressField from '@/components/AddressField';
import { integrationStatuses } from '@/lib/env';
import { kr, dkDate } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import { saveProperty, setPrimary, addValuation, deleteProperty } from './actions';

export const metadata = { title: 'Min bolig' };

export default async function Bolig({ searchParams }: { searchParams: Promise<{ id?: string; ny?: string; gemt?: string; fjernet?: string; fejl?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const { data: props } = await sb.from('properties').select('*').eq('member_id', s.memberId).order('is_primary', { ascending: false }).order('created_at');
  const list = props ?? [];
  const current = sp.ny ? null : list.find((p) => p.id === sp.id) ?? list[0] ?? null;
  const { data: vals } = current ? await sb.from('property_valuations').select('*').eq('property_id', current.id).order('valuation_date', { ascending: false }) : { data: [] };
  let photo: string | null = null;
  if (current?.image_path) { const { data } = await sb.storage.from('documents').createSignedUrl(current.image_path, 3600); photo = data?.signedUrl ?? null; }
  const auto = integrationStatuses().find((i) => i.key === 'market_data');
  const reno = ((current?.renovations as { note?: string }[] | null) ?? []).map((r) => r.note).filter(Boolean).join('\n');
  const by = (k: string) => (vals ?? []).filter((v) => v.kind === k);
  const Row = (v: NonNullable<typeof vals>[number]) => (
    <li key={v.id}><span><b>{kr(v.estimate)}</b>{v.low && v.high ? <span className="muted"> · interval {kr(v.low)}–{kr(v.high)}</span> : null}<br /><small className="muted">{v.source} · {dkDate(v.valuation_date)}</small></span></li>
  );

  return (
    <>
      <h1>Min bolig</h1>
      <p className="sub">Dine boligoplysninger bruges til værdi, friværdi og anbefalinger.</p>
      {sp.gemt && <div className="ok">Gemt.</div>}
      {sp.fjernet && <div className="ok">Boligen er fjernet.</div>}
      {sp.fejl && <div className="err" role="alert">{sp.fejl === 'adresse' ? 'Adresse mangler.' : sp.fejl === 'billede' ? 'Billedet skal være en billedfil under 8 MB.' : 'Udfyld vurderingens beløb.'}</div>}

      <div className="admin-tabs">
        {list.map((p) => <Link key={p.id} href={`/app/bolig?id=${p.id}`} aria-current={current?.id === p.id ? 'page' : undefined}>{p.address}{p.is_primary ? ' (primær)' : ''}</Link>)}
        <Link href="/app/bolig?ny=1" aria-current={sp.ny ? 'page' : undefined}>+ Tilføj bolig</Link>
      </div>

      <div className="panel">
        <h2>{current ? 'Boligoplysninger' : 'Tilføj bolig'}</h2>
        {photo && <img src={photo} alt={`Billede af ${current?.address}`} style={{ maxHeight: 240, borderRadius: 8, marginBottom: 16 }} />}
        <form action={saveProperty} key={current?.id ?? 'ny'}>
          {current && <input type="hidden" name="id" value={current.id} />}
          <AddressField defaultValue={current?.address ?? ''} />
          <div className="field-row">
            <label className="fld">Boligtype<select name="property_type" defaultValue={current?.property_type ?? ''}><option value="">Vælg</option><option value="ejerlejlighed">Ejerlejlighed</option><option value="villa">Villa</option><option value="raekkehus">Rækkehus</option><option value="andelsbolig">Andelsbolig</option><option value="fritidshus">Fritidshus</option><option value="andet">Andet</option></select></label>
            <label className="fld">Stand<select name="condition" defaultValue={current?.condition ?? ''}><option value="">Vælg</option><option value="daarlig">Dårlig</option><option value="middel">Middel</option><option value="god">God</option><option value="meget_god">Meget god</option></select></label>
          </div>
          <div className="field-row three">
            <label className="fld">Boligareal (m²)<input name="area_m2" inputMode="decimal" defaultValue={current?.area_m2 ?? ''} /></label>
            <label className="fld">Værelser<input name="rooms" inputMode="decimal" defaultValue={current?.rooms ?? ''} /></label>
            <label className="fld">Etage<input name="floor" inputMode="numeric" defaultValue={current?.floor ?? ''} /></label>
          </div>
          <div className="field-row three">
            <label className="fld">Energimærke<input name="energy_label" maxLength={3} defaultValue={current?.energy_label ?? ''} /></label>
            <label className="fld">Købsdato<input name="purchase_date" type="date" defaultValue={current?.purchase_date ?? ''} /></label>
            <label className="fld">Købspris (kr.)<input name="purchase_price" inputMode="numeric" defaultValue={current?.purchase_price ? Math.round(current.purchase_price / 100) : ''} /></label>
          </div>
          <div className="field-row">
            <label className="fld">Ejerudgifter pr. måned (kr.)<input name="monthly_owner_cost" inputMode="numeric" defaultValue={current?.monthly_owner_cost ? Math.round(current.monthly_owner_cost / 100) : ''} /></label>
            <label className="fld">Energi pr. måned (kr.)<input name="monthly_energy_cost" inputMode="numeric" defaultValue={current?.monthly_energy_cost ? Math.round(current.monthly_energy_cost / 100) : ''} /></label>
          </div>
          <label className="check"><input type="checkbox" name="has_elevator" defaultChecked={!!current?.has_elevator} /> <span>Elevator</span></label>
          <label className="check"><input type="checkbox" name="has_balcony" defaultChecked={!!current?.has_balcony} /> <span>Altan eller terrasse</span></label>
          <label className="fld">Renoveringer<textarea name="renovations" rows={3} defaultValue={reno} /></label>
          <label className="fld">Billede af boligen <small>Valgfrit. Gemmes privat.</small><input name="photo" type="file" accept="image/*" /></label>
          <button className="btn" type="submit">Gem</button>
          {current && !current.is_primary && <button className="btn ghost" style={{ marginLeft: 8 }} formAction={setPrimary}>Gør til primær bolig</button>}
          {current && <ConfirmButton className="btn ghost btn-gap" formAction={deleteProperty} message={`Fjern ${current.address}? Boligens vurderinger, lån, forsikringer og tilknyttede data slettes også. Det kan ikke fortrydes.`}>Fjern bolig</ConfirmButton>}
        </form>
      </div>

      {current && (
        <div className="panel">
          <h2>Vurderinger</h2>
          <div className="banner">Vurderingerne er adskilt efter oprindelse. En vurdering fra en ejendomsmægler og et automatisk estimat er ikke det samme.</div>
          <h3>Vurdering fra AXIOM-ejendomsmægler</h3>
          {by('professional').length ? <ul className="list">{by('professional').map(Row)}</ul> : <p className="muted">Ingen endnu. <Link href="/app/saelg">Bestil en personlig vurdering</Link>.</p>}
          <h3>Automatisk estimat</h3>
          {by('automatic').length ? <ul className="list">{by('automatic').map(Row)}</ul> : <p className="muted">Ikke aktivt. Kræver en datakilde ({auto?.missing.join(', ')}).</p>}
          <h3>Dit eget skøn</h3>
          {by('manual').length ? <ul className="list">{by('manual').map(Row)}</ul> : <p className="muted">Ingen endnu.</p>}
          <form action={addValuation} style={{ marginTop: 16 }}>
            <input type="hidden" name="property_id" value={current.id} />
            <div className="field-row three">
              <label className="fld">Værdi (kr.)<input name="estimate" inputMode="numeric" required /></label>
              <label className="fld">Fra (kr.) <small>Valgfri</small><input name="low" inputMode="numeric" /></label>
              <label className="fld">Til (kr.) <small>Valgfri</small><input name="high" inputMode="numeric" /></label>
            </div>
            <div className="field-row">
              <label className="fld">Dato<input name="valuation_date" type="date" /></label>
              <label className="fld">Note<input name="notes" /></label>
            </div>
            <button className="btn ghost" type="submit">Tilføj eget skøn</button>
          </form>
        </div>
      )}
    </>
  );
}
