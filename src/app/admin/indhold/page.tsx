import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { getSetting } from '@/lib/settings';
import { FlashMessage, readFlash } from '../_shared';
import { saveReport, deleteReport, saveArticle, deleteArticle, setContactHandled, broadcastNotification } from './actions';

export const dynamic = 'force-dynamic';

interface Section { heading?: string; body?: string; source?: string; source_date?: string }
interface Report { id: string; title: string; region: string | null; member_id: string | null; period_start: string | null; period_end: string | null; sections: Section[] | null; status: string }
interface Article { id: string; slug: string; category: string; title: string; summary: string | null; body: string | null; cost_estimate_low: number | null; cost_estimate_high: number | null; value_effect_note: string | null; estimate_source: string | null; is_published: boolean }
interface Contact { id: string; name: string; email: string; message: string; handled: boolean; created_at: string }
interface MemberOpt { id: string; profiles: { full_name: string | null } | null }

const kroner = (ore: number | null) => (ore == null ? '' : String(ore / 100).replace('.', ','));
const EXTRA_SECTIONS = 2;

function ReportForm({ r, members }: { r?: Report; members: MemberOpt[] }) {
  const secs: Section[] = [...(r?.sections ?? [])];
  for (let i = 0; i < EXTRA_SECTIONS; i++) secs.push({});
  return (
    <form action={saveReport}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="field-row">
        <label className="fld">Titel<input name="title" defaultValue={r?.title ?? ''} required /></label>
        <label className="fld">Region<input name="region" defaultValue={r?.region ?? ''} /></label>
      </div>
      <div className="field-row three">
        <label className="fld">Medlem (valgfri)
          <select name="member_id" defaultValue={r?.member_id ?? ''}>
            <option value="">Generel rapport (alle)</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.profiles?.full_name ?? m.id.slice(0, 8)}</option>)}
          </select>
        </label>
        <label className="fld">Periode fra<input name="period_start" type="date" defaultValue={r?.period_start ?? ''} /></label>
        <label className="fld">Periode til<input name="period_end" type="date" defaultValue={r?.period_end ?? ''} /></label>
      </div>
      <h3>Sektioner</h3>
      <p className="sub">Hver sektion skal have kilde og kildedato for at rapporten kan publiceres. Tomme rækker ignoreres.</p>
      {secs.map((s, i) => (
        <div key={i} className="panel" style={{ marginBottom: 12 }}>
          <div className="field-row">
            <label className="fld">Overskrift<input name="s_heading" defaultValue={s.heading ?? ''} /></label>
            <div className="field-row">
              <label className="fld">Kilde<input name="s_source" defaultValue={s.source ?? ''} /></label>
              <label className="fld">Kildedato<input name="s_date" type="date" defaultValue={s.source_date ?? ''} /></label>
            </div>
          </div>
          <label className="fld">Tekst<textarea name="s_body" rows={4} defaultValue={s.body ?? ''} /></label>
        </div>
      ))}
      <label className="check"><input type="checkbox" name="status" value="published" defaultChecked={r?.status === 'published'} /> Publicér (synlig for medlemmer)</label>
      <button className="btn small" type="submit">{r ? 'Gem rapport' : 'Opret rapport'}</button>
    </form>
  );
}

function ArticleForm({ a }: { a?: Article }) {
  return (
    <form action={saveArticle}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="field-row three">
        <label className="fld">Slug<input name="slug" defaultValue={a?.slug ?? ''} required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
        <label className="fld">Kategori<input name="category" defaultValue={a?.category ?? ''} required /></label>
        <label className="fld">Titel<input name="title" defaultValue={a?.title ?? ''} required /></label>
      </div>
      <label className="fld">Resumé<textarea name="summary" rows={2} defaultValue={a?.summary ?? ''} /></label>
      <label className="fld">Tekst<textarea name="body" rows={6} defaultValue={a?.body ?? ''} /></label>
      <div className="field-row three">
        <label className="fld">Pris fra (kr.)<input name="cost_low" inputMode="decimal" defaultValue={kroner(a?.cost_estimate_low ?? null)} /></label>
        <label className="fld">Pris til (kr.)<input name="cost_high" inputMode="decimal" defaultValue={kroner(a?.cost_estimate_high ?? null)} /></label>
        <label className="fld">Kilde til prisinterval<input name="estimate_source" defaultValue={a?.estimate_source ?? ''} /><small>Påkrævet for at publicere et prisinterval.</small></label>
      </div>
      <label className="fld">Note om værdieffekt<textarea name="value_effect_note" rows={2} defaultValue={a?.value_effect_note ?? ''} /></label>
      <label className="check"><input type="checkbox" name="is_published" defaultChecked={a?.is_published ?? false} /> Publiceret</label>
      <button className="btn small" type="submit">{a ? 'Gem artikel' : 'Opret artikel'}</button>
    </form>
  );
}

export default async function IndholdPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff();
  const flash = await readFlash(searchParams);
  const sb = await supabaseServer();
  const [{ data: rep }, { data: art }, { data: con }, { data: mem }, kinds] = await Promise.all([
    sb.from('market_reports').select('*').order('created_at', { ascending: false }),
    sb.from('inspiration_articles').select('*').order('created_at', { ascending: false }),
    sb.from('contact_requests').select('*').order('created_at', { ascending: false }).limit(100),
    sb.from('members').select('id, profiles(full_name)').order('created_at', { ascending: false }).limit(500),
    getSetting<string[]>('notifications.kinds', []),
  ]);
  const reports = (rep ?? []) as Report[];
  const articles = (art ?? []) as Article[];
  const contacts = (con ?? []) as Contact[];
  const members = (mem ?? []) as unknown as MemberOpt[];
  const open = contacts.filter((c) => !c.handled).length;

  return (
    <>
      <h1>Indhold</h1>
      <p className="sub">Markedsrapporter, inspirationsartikler, henvendelser og notifikationer. Forsideindhold og medlemsbetingelser redigeres under <Link href="/admin/indstillinger">Indstillinger</Link>.</p>
      <FlashMessage flash={flash} />

      <div className="panel">
        <h2>Markedsrapporter</h2>
        <details className="adm-details"><summary><b>Ny rapport</b></summary><div style={{ marginTop: 16 }}><ReportForm members={members} /></div></details>
        {reports.length === 0 && <div className="empty" style={{ marginTop: 16 }}><b>Ingen rapporter</b>Der er ikke oprettet nogen markedsrapporter.</div>}
        {reports.map((r) => (
          <details key={r.id} className="adm-details" style={{ marginTop: 14, borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            <summary><b>{r.title}</b> <span className={`tag ${r.status === 'published' ? 'active' : 'off'}`}>{r.status === 'published' ? 'Publiceret' : 'Kladde'}</span> <span className="muted">{r.region ?? ''}</span></summary>
            <div style={{ marginTop: 16 }}>
              <ReportForm r={r} members={members} />
              <form action={deleteReport} style={{ marginTop: 8 }}><input type="hidden" name="id" value={r.id} /><button className="btn small danger" type="submit">Slet rapport</button></form>
            </div>
          </details>
        ))}
      </div>

      <div className="panel">
        <h2>Inspirationsartikler</h2>
        <details className="adm-details"><summary><b>Ny artikel</b></summary><div style={{ marginTop: 16 }}><ArticleForm /></div></details>
        {articles.length === 0 && <div className="empty" style={{ marginTop: 16 }}><b>Ingen artikler</b>Der er ikke oprettet nogen artikler.</div>}
        {articles.map((a) => (
          <details key={a.id} className="adm-details" style={{ marginTop: 14, borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            <summary><b>{a.title}</b> <span className={`tag ${a.is_published ? 'active' : 'off'}`}>{a.is_published ? 'Publiceret' : 'Kladde'}</span> <span className="muted">{a.category}</span></summary>
            <div style={{ marginTop: 16 }}>
              <ArticleForm a={a} />
              <form action={deleteArticle} style={{ marginTop: 8 }}><input type="hidden" name="id" value={a.id} /><button className="btn small danger" type="submit">Slet artikel</button></form>
            </div>
          </details>
        ))}
      </div>

      <div className="panel">
        <h2>Henvendelser fra kontaktformularen {open > 0 && <span className="tag pending">{open} ubehandlede</span>}</h2>
        {contacts.length === 0 ? (
          <div className="empty"><b>Ingen henvendelser</b>Der er ikke modtaget nogen henvendelser.</div>
        ) : (
          <ul className="list">
            {contacts.map((c) => (
              <li key={c.id}>
                <div>
                  <b>{c.name}</b> · <a href={`mailto:${c.email}`}>{c.email}</a> <span className="muted">· {dkDate(c.created_at)}</span>
                  <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{c.message}</p>
                </div>
                <form action={setContactHandled} className="row-actions">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="handled" value={c.handled ? 'false' : 'true'} />
                  <span className={`tag ${c.handled ? 'active' : 'pending'}`}>{c.handled ? 'Behandlet' : 'Ny'}</span>
                  <button className="btn small ghost" type="submit">{c.handled ? 'Markér som ubehandlet' : 'Markér som behandlet'}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel">
        <h2>Udsend notifikation</h2>
        <p className="sub">Oprettes i dashboardet for alle medlemmer med status &quot;aktiv&quot;. Kan ikke fortrydes. E-mailudsendelse sker ikke herfra.</p>
        <form action={broadcastNotification}>
          <div className="field-row">
            <label className="fld">Type
              {kinds.length > 0 ? (
                <select name="kind" defaultValue={kinds[0]}>{kinds.map((k) => <option key={k} value={k}>{k}</option>)}</select>
              ) : (
                <input name="kind" required />
              )}
            </label>
            <label className="fld">Titel<input name="title" required /></label>
          </div>
          <label className="fld">Tekst<textarea name="body" rows={3} /></label>
          <label className="check"><input type="checkbox" name="confirm" /> Jeg bekræfter, at beskeden sendes til alle aktive medlemmer.</label>
          <button className="btn small" type="submit">Send til alle aktive medlemmer</button>
        </form>
      </div>
    </>
  );
}
