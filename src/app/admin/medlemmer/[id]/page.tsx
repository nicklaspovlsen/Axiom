import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseService } from '@/lib/supabase/admin';
import { kr, dkDate } from '@/lib/format';
import { MEMBER_STATUS, SUB_STATUS, PAY_STATUS, SAVING_CATEGORY, REC_STATUS, tagClass, tenure } from '../../_core/labels';
import { addSaving, addValuation, addRecommendation, addNotification, changeMemberStatus } from './actions';

export const dynamic = 'force-dynamic';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function MemberDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  const { ok, err } = await searchParams;
  const sb = await supabaseServer();

  const { data: member } = await sb.from('members').select('*, profiles(full_name, phone, role, created_at)').eq('id', id).maybeSingle();
  if (!member) notFound();

  let email: string | null = null;
  try { const { data } = await supabaseService().auth.admin.getUserById(member.user_id); email = data.user?.email ?? null; } catch { /* service-role ikke sat */ }

  const [props, subs, pays, savings, recs, docs] = await Promise.all([
    sb.from('properties').select('*').eq('member_id', id).order('is_primary', { ascending: false }),
    sb.from('subscriptions').select('*, membership_plans(name, price_amount, billing_interval)').eq('member_id', id).order('created_at', { ascending: false }),
    sb.from('payments').select('*').eq('member_id', id).order('created_at', { ascending: false }).limit(50),
    sb.from('savings').select('*').eq('member_id', id).order('created_at', { ascending: false }),
    sb.from('recommendations').select('*').eq('member_id', id).order('created_at', { ascending: false }),
    sb.from('documents').select('id, title, category, created_at, property_id').eq('member_id', id).order('created_at', { ascending: false }),
  ]);
  const properties: any[] = props.data ?? [];
  const propIds = properties.map((p) => p.id);
  const { data: valData } = propIds.length
    ? await sb.from('property_valuations').select('*').in('property_id', propIds).order('valuation_date', { ascending: false })
    : { data: [] as any[] };
  const valuations: any[] = valData ?? [];
  const documents: any[] = docs.data ?? [];
  const docTitle = (docId: string | null) => documents.find((d) => d.id === docId)?.title ?? null;
  const propAddr = (pid: string) => properties.find((p) => p.id === pid)?.address ?? '–';
  const professional = valuations.filter((v) => v.kind === 'professional' || v.kind === 'manual');
  const automatic = valuations.filter((v) => v.kind === 'automatic');
  const isAdmin = session.role === 'admin';

  const savingRows = (kind: string) => (savings.data ?? []).filter((x: any) => x.kind === kind);
  const savingsTable = (rows: any[]) => rows.length === 0 ? <p className="sub">Ingen.</p> : (
    <div className="table-wrap"><table className="t">
      <thead><tr><th>Kategori</th><th>Pr. år</th><th>Beskrivelse</th><th>Bevis</th><th>Verificeret</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id}><td>{SAVING_CATEGORY[r.category] ?? r.category}</td><td>{kr(r.annual_amount)}</td><td>{r.description ?? '–'}</td>
          <td>{docTitle(r.evidence_document_id) ?? '–'}</td><td>{r.verified_at ? dkDate(r.verified_at) : '–'}</td></tr>))}</tbody>
    </table></div>
  );
  const valTable = (rows: any[]) => rows.length === 0 ? <p className="sub">Ingen.</p> : (
    <div className="table-wrap"><table className="t">
      <thead><tr><th>Dato</th><th>Bolig</th><th>Vurdering</th><th>Interval</th><th>Kilde</th></tr></thead>
      <tbody>{rows.map((v) => (
        <tr key={v.id}><td>{dkDate(v.valuation_date)}</td><td>{propAddr(v.property_id)}</td><td>{kr(v.estimate)}</td>
          <td>{v.low != null || v.high != null ? `${kr(v.low)} – ${kr(v.high)}` : '–'}</td><td>{v.source}{v.notes ? ` (${v.notes})` : ''}</td></tr>))}</tbody>
    </table></div>
  );

  return (
    <>
      <p><Link href="/admin/medlemmer">← Alle medlemmer</Link></p>
      {ok && <div className="ok" role="status">{ok}</div>}
      {err && <div className="err" role="alert">{err}</div>}

      <div className="panel">
        <h2>{member.profiles?.full_name ?? '(uden navn)'}</h2>
        <div className="grid3">
          <div className="metric"><span>Status</span><b style={{ fontSize: '1.3rem' }}>{MEMBER_STATUS[member.status] ?? member.status}</b></div>
          <div className="metric"><span>Tilmeldt</span><b style={{ fontSize: '1.3rem' }}>{dkDate(member.joined_at)}</b><small>Anciennitet: {tenure(member.joined_at, member.canceled_at)}</small></div>
          <div className="metric"><span>Kontakt</span><b style={{ fontSize: '1.1rem' }}>{email ?? 'E-mail ikke tilgængelig'}</b><small>{member.profiles?.phone ?? 'Intet telefonnummer'}</small></div>
        </div>
        <p className="admin-core-note">Rolle: {member.profiles?.role}. Oprettet {dkDate(member.created_at)}.{member.canceled_at ? ` Opsagt ${dkDate(member.canceled_at)}.` : ''} Mål: {Array.isArray(member.goals) && member.goals.length ? member.goals.join(', ') : 'ingen angivet'}.</p>
        {isAdmin && (
          <form action={changeMemberStatus} className="filter-row" style={{ marginTop: 16 }}>
            <input type="hidden" name="member_id" value={id} />
            <label className="fld">Skift medlemsstatus
              <select name="status" defaultValue={member.status}>{Object.entries(MEMBER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <button className="btn small danger" type="submit">Gem status</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Boliger</h2>
        {properties.length === 0 ? <div className="empty"><b>Ingen boliger</b>Medlemmet har ikke oprettet en bolig.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Adresse</th><th>Type</th><th>Areal</th><th>Værelser</th><th>Købspris</th><th>Købsdato</th></tr></thead>
            <tbody>{properties.map((p) => (
              <tr key={p.id}><td>{p.address}{p.postal_code ? `, ${p.postal_code} ${p.city ?? ''}` : ''}{p.is_primary && <> <span className="tag">Primær</span></>}</td>
                <td>{p.property_type ?? '–'}</td><td>{p.area_m2 != null ? `${p.area_m2} m²` : '–'}</td><td>{p.rooms ?? '–'}</td><td>{kr(p.purchase_price)}</td><td>{dkDate(p.purchase_date)}</td></tr>))}</tbody>
          </table></div>
        )}
      </div>

      <div className="grid2">
        <div className="panel">
          <h2>Abonnement</h2>
          {(subs.data ?? []).length === 0 ? <div className="empty"><b>Intet abonnement</b></div> : (
            <ul className="list">{(subs.data ?? []).map((x: any) => (
              <li key={x.id}><div><b>{x.membership_plans?.name ?? 'Uden plan'}</b><br />
                <span className="sub">{x.membership_plans ? `${kr(x.membership_plans.price_amount)} pr. ${x.membership_plans.billing_interval === 'year' ? 'år' : 'måned'}` : ''}
                  {x.current_period_end ? ` · periode slutter ${dkDate(x.current_period_end)}` : ''}{x.trial_end ? ` · prøve til ${dkDate(x.trial_end)}` : ''}{x.promo_code ? ` · kode ${x.promo_code}` : ''}</span></div>
                <span className={`tag ${tagClass(x.status)}`}>{SUB_STATUS[x.status] ?? x.status}</span></li>))}</ul>
          )}
        </div>
        <div className="panel">
          <h2>Betalinger</h2>
          {(pays.data ?? []).length === 0 ? <div className="empty"><b>Ingen betalinger</b></div> : (
            <div className="table-wrap"><table className="t">
              <thead><tr><th>Dato</th><th>Beløb</th><th>Status</th></tr></thead>
              <tbody>{(pays.data ?? []).map((x: any) => (
                <tr key={x.id}><td>{dkDate(x.paid_at ?? x.created_at)}</td><td>{kr(x.amount)}</td><td><span className={`tag ${tagClass(x.status)}`}>{PAY_STATUS[x.status] ?? x.status}</span></td></tr>))}</tbody>
            </table></div>
          )}
        </div>
      </div>

      <div className="panel">
        <h2>Besparelser</h2>
        <h3>Realiserede (dokumenteret og verificeret)</h3>
        {savingsTable(savingRows('realized'))}
        <h3 style={{ marginTop: 20 }}>Potentielle (ikke realiseret)</h3>
        {savingsTable(savingRows('potential'))}
        <h3 style={{ marginTop: 24 }}>Tilføj besparelse</h3>
        <form action={addSaving}>
          <input type="hidden" name="member_id" value={id} />
          <div className="field-row three">
            <label className="fld">Type
              <select name="kind" defaultValue="potential"><option value="potential">Potentiel</option><option value="realized">Realiseret (kræver dokument)</option></select></label>
            <label className="fld">Kategori
              <select name="category" required>{Object.entries(SAVING_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="fld">Årligt beløb (kr.)<input name="annual_amount" inputMode="decimal" required /></label>
          </div>
          <label className="fld">Dokument som bevis <small>Påkrævet for realiseret besparelse. Kun medlemmets egne dokumenter.</small>
            <select name="evidence_document_id" defaultValue="">
              <option value="">Intet dokument</option>
              {documents.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.category}, {dkDate(d.created_at)})</option>)}
            </select></label>
          <label className="fld">Beskrivelse<textarea name="description" rows={2} /></label>
          <button className="btn small" type="submit">Gem besparelse</button>
        </form>
        <p className="admin-core-note">Realiserede besparelser verificeres i dit navn og med dags dato, når de gemmes.</p>
      </div>

      <div className="panel">
        <h2>Vurderinger</h2>
        <h3>Professionelle / manuelle <span className="tag fact">Registreret af personale</span></h3>
        {valTable(professional)}
        <h3 style={{ marginTop: 20 }}>Automatiske <span className="tag est">Estimat</span></h3>
        {valTable(automatic)}
        <h3 style={{ marginTop: 24 }}>Registrér manuel vurdering</h3>
        {properties.length === 0 ? <p className="sub">Kræver, at medlemmet har en bolig.</p> : (
          <form action={addValuation}>
            <input type="hidden" name="member_id" value={id} />
            <div className="field-row">
              <label className="fld">Bolig<select name="property_id" required>{properties.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}</select></label>
              <label className="fld">Kilde <small>Fx navn på mægler eller vurderingsfirma</small><input name="source" required /></label>
            </div>
            <div className="field-row three">
              <label className="fld">Vurdering (kr.)<input name="estimate" inputMode="decimal" required /></label>
              <label className="fld">Lav (kr.)<input name="low" inputMode="decimal" /></label>
              <label className="fld">Høj (kr.)<input name="high" inputMode="decimal" /></label>
            </div>
            <div className="field-row">
              <label className="fld">Vurderingsdato<input name="valuation_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
              <label className="fld">Note<input name="notes" /></label>
            </div>
            <button className="btn small" type="submit">Gem vurdering</button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Anbefalinger</h2>
        {(recs.data ?? []).length === 0 ? <p className="sub">Ingen anbefalinger.</p> : (
          <ul className="list">{(recs.data ?? []).map((r: any) => (
            <li key={r.id}><div><b>{r.title}</b> <span className="tag">{r.kind}</span><br /><span className="sub">{r.body ?? ''} · {dkDate(r.created_at)}</span></div>
              <span className={`tag ${tagClass(r.status)}`}>{REC_STATUS[r.status] ?? r.status}</span></li>))}</ul>
        )}
        <h3 style={{ marginTop: 24 }}>Opret anbefaling</h3>
        <form action={addRecommendation}>
          <input type="hidden" name="member_id" value={id} />
          <div className="field-row">
            <label className="fld">Type <small>Fx lån, forsikring, energi</small><input name="kind" required /></label>
            <label className="fld">Bolig (valgfri)<select name="property_id" defaultValue=""><option value="">Ingen</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}</select></label>
          </div>
          <label className="fld">Titel<input name="title" required /></label>
          <label className="fld">Tekst<textarea name="body" rows={3} /></label>
          <button className="btn small" type="submit">Opret anbefaling</button>
        </form>
      </div>

      <div className="panel">
        <h2>Send besked til medlemmet</h2>
        <p className="sub">Vises som manuel notifikation hos medlemmet.</p>
        <form action={addNotification}>
          <input type="hidden" name="member_id" value={id} />
          <label className="fld">Titel<input name="title" required /></label>
          <label className="fld">Besked<textarea name="body" rows={3} /></label>
          <label className="fld">Link (valgfrit) <small>Intern sti, fx /app/dokumenter</small><input name="link" placeholder="/app" /></label>
          <button className="btn small" type="submit">Send besked</button>
        </form>
      </div>
    </>
  );
}
