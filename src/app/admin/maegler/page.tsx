import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate, num } from '@/lib/format';
import { SALE_STATUS, SALE_ACTIVITY_KIND, tagClass } from '../_core/labels';
import { updateSale, addSaleActivity } from './actions';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */

export default async function BrokerPage({ searchParams }: { searchParams: Promise<{ status?: string; ok?: string; err?: string; open?: string }> }) {
  await requireStaff();
  const { status = '', ok, err, open } = await searchParams;
  const sb = await supabaseServer();
  const head = { count: 'exact' as const, head: true };
  const cnt = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? null : (r.count ?? 0); };

  let list = sb.from('property_sales')
    .select('*, properties(address, postal_code, city), members(user_id, profiles(full_name))')
    .order('created_at', { ascending: false }).limit(200);
  if (status && SALE_STATUS[status]) list = list.eq('status', status);

  const [sales, advisors, active, requested, considering, completed] = await Promise.all([
    list,
    sb.from('profiles').select('id, full_name, role').in('role', ['advisor', 'admin']).order('full_name'),
    cnt(sb.from('property_sales').select('id', head).not('status', 'in', '(completed,canceled)')),
    cnt(sb.from('property_sales').select('id', head).in('status', ['requested', 'valuation'])),
    cnt(sb.from('members').select('id', head).contains('goals', ['considering_sale'])),
    cnt(sb.from('property_sales').select('id', head).eq('status', 'completed')),
  ]);
  const rows: any[] = sales.data ?? [];
  const advisorList: any[] = advisors.data ?? [];
  const advisorName = (id: string | null) => advisorList.find((a) => a.id === id)?.full_name ?? (id ? 'Ukendt' : 'Ingen');

  const acts = rows.length
    ? ((await sb.from('sale_activities').select('*').in('sale_id', rows.map((r) => r.id)).order('occurred_at', { ascending: false })).data ?? [])
    : [];
  const back = `/admin/maegler${status ? `?status=${status}` : ''}`;
  const v = (n: number | null) => (n == null ? 'Fejl ved opslag' : num(n));

  return (
    <>
      <div className="banner">Tallene er optalt direkte i databasen (salgssager og medlemmers mål). Det er ikke en prognose.</div>
      {ok && <div className="ok" role="status">{ok}</div>}
      {err && <div className="err" role="alert">{err}</div>}

      <div className="panel">
        <h2>Nøgletal</h2>
        <div className="grid3">
          <div className="metric"><span>Aktive salgssager</span><b>{v(active)}</b><small>Alle statusser undtagen gennemført og annulleret</small></div>
          <div className="metric"><span>Anmodede vurderinger</span><b>{v(requested)}</b><small>Salgssager med status anmodet eller vurdering</small></div>
          <div className="metric"><span>Medlemmer der overvejer salg</span><b>{v(considering)}</b><small>Medlemmer med målet considering_sale</small></div>
          <div className="metric"><span>Gennemførte handler</span><b>{v(completed)}</b><small>Salgssager med status gennemført</small></div>
          <div className="metric"><span>Salgsomkostninger</span><b style={{ fontSize: '1.2rem' }}>Registreres ikke endnu</b></div>
        </div>
        <h3 style={{ marginTop: 20 }}>Forventet kapacitetsbehov</h3>
        <p className="sub">Grundlag, ikke en prognose: {v(active)} aktive salgssager, {v(requested)} anmodede vurderinger og {v(considering)} medlemmer, der overvejer salg.</p>
      </div>

      <form className="filter-row" method="get">
        <label className="fld">Status
          <select name="status" defaultValue={status}><option value="">Alle</option>{Object.entries(SALE_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <button className="btn small" type="submit">Filtrér</button>
        {status && <Link className="btn ghost small" href="/admin/maegler">Nulstil</Link>}
      </form>

      <div className="panel">
        <h2>Salgssager</h2>
        {sales.error && <div className="err">{sales.error.message}</div>}
        {rows.length === 0 ? <div className="empty"><b>Ingen salgssager</b>Ingen salgssager matcher filteret.</div> : rows.map((r) => {
          const myActs = acts.filter((a: any) => a.sale_id === r.id);
          return (
            <details className="admin-core-sale" key={r.id} open={open === r.id}>
              <summary>
                <span><b>{r.properties?.address ?? '–'}</b>{r.properties?.city ? `, ${r.properties.city}` : ''} · {r.members?.profiles?.full_name ?? '(uden navn)'}</span>
                <span><span className={`tag ${tagClass(r.status)}`}>{SALE_STATUS[r.status] ?? r.status}</span> <span className="tag">{r.visibility === 'discreet' ? 'Diskret' : 'Offentlig'}</span> {kr(r.asking_price)}</span>
              </summary>
              <p className="admin-core-note">Oprettet {dkDate(r.created_at)} · Rådgiver: {advisorName(r.advisor_id)} · <Link href={`/admin/medlemmer/${r.member_id}`}>Åbn medlem</Link></p>
              <form action={updateSale}>
                <input type="hidden" name="sale_id" value={r.id} /><input type="hidden" name="back" value={`${back}${back.includes('?') ? '&' : '?'}open=${r.id}`} />
                <div className="field-row three">
                  <label className="fld">Status<select name="status" defaultValue={r.status}>{Object.entries(SALE_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                  <label className="fld">Synlighed<select name="visibility" defaultValue={r.visibility}><option value="public">Offentlig</option><option value="discreet">Diskret</option></select></label>
                  <label className="fld">Udbudspris (kr.)<input name="asking_price" inputMode="decimal" defaultValue={r.asking_price != null ? String(r.asking_price / 100) : ''} /></label>
                </div>
                <label className="fld">Rådgiver
                  <select name="advisor_id" defaultValue={r.advisor_id ?? ''}><option value="">Ingen</option>
                    {advisorList.map((a) => <option key={a.id} value={a.id}>{a.full_name ?? a.id} ({a.role === 'admin' ? 'admin' : 'rådgiver'})</option>)}</select></label>
                <label className="fld">Noter (interne)<textarea name="notes" rows={2} defaultValue={r.notes ?? ''} /></label>
                <button className="btn small" type="submit">Gem salgssag</button>
              </form>

              <h3 style={{ marginTop: 20 }}>Aktiviteter</h3>
              {myActs.length === 0 ? <p className="sub">Ingen aktiviteter.</p> : (
                <ul className="list">{myActs.map((a: any) => (
                  <li key={a.id}><div><b>{a.title}</b> <span className="tag">{SALE_ACTIVITY_KIND[a.kind] ?? a.kind}</span><br /><span className="sub">{a.detail ?? ''} · {dkDate(a.occurred_at)}</span></div>
                    <span className={`tag ${a.visible_to_member ? 'active' : 'off'}`}>{a.visible_to_member ? 'Synlig for medlem' : 'Intern'}</span></li>))}</ul>
              )}
              <form action={addSaleActivity} style={{ marginTop: 12 }}>
                <input type="hidden" name="sale_id" value={r.id} /><input type="hidden" name="back" value={`${back}${back.includes('?') ? '&' : '?'}open=${r.id}`} />
                <div className="field-row">
                  <label className="fld">Type<select name="kind">{Object.entries(SALE_ACTIVITY_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                  <label className="fld">Titel<input name="title" required /></label>
                </div>
                <label className="fld">Detaljer<textarea name="detail" rows={2} /></label>
                <label className="check"><input type="checkbox" name="visible_to_member" /> Synlig for medlemmet</label>
                <button className="btn small ghost" type="submit">Tilføj aktivitet</button>
              </form>
            </details>
          );
        })}
      </div>
    </>
  );
}
