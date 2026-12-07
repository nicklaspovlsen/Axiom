import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate } from '@/lib/format';
import { saveProject, deleteProject, uploadInspirationImage, toggleSaved } from './actions';

export const dynamic = 'force-dynamic';

const CATEGORIES = ['Køkkener', 'Badeværelser', 'Gulve', 'Belysning', 'Indretning', 'Specialinventar', 'Planløsninger', 'Altaner og terrasser', 'Energirenovering', 'Materialer', 'Have og uderum', 'Arkitektur', 'Vedligeholdelse'];
const STATUS: Record<string, string> = { idea: 'Idé', planning: 'Planlægning', in_progress: 'I gang', completed: 'Gennemført' };
const inKr = (ore: number | null) => (ore == null ? '' : String(Math.round(ore / 100)));

export default async function Living({ searchParams }: { searchParams: Promise<{ kategori?: string; ok?: string; fejl?: string; rediger?: string }> }) {
  const q = await searchParams;
  const s = await requireMember();
  const sb = await supabaseServer();
  const kat = CATEGORIES.includes(q.kategori ?? '') ? q.kategori! : null;

  let aq = sb.from('inspiration_articles').select('id, slug, category, title, summary').eq('is_published', true).order('published_at', { ascending: false, nullsFirst: false });
  if (kat) aq = aq.eq('category', kat);
  const { data: articles } = await aq;
  const { data: saved } = await sb.from('saved_inspiration').select('article_id').eq('member_id', s.memberId);
  const savedIds = new Set((saved ?? []).map((r: any) => r.article_id));
  const { data: projects } = await sb.from('renovation_projects').select('*').eq('member_id', s.memberId).order('created_at', { ascending: false });
  const { data: files } = await sb.storage.from('documents').list(`${s.memberId}/living`, { limit: 50, sortBy: { column: 'created_at', order: 'desc' } });

  const projs = projects ?? [];
  const editing = projs.find((p: any) => p.id === q.rediger) as any;
  const completed = projs.filter((p: any) => p.status === 'completed');
  const spent = completed.reduce((a: number, p: any) => a + (p.actual_cost ?? 0), 0);
  const back = kat ? `/app/living?kategori=${encodeURIComponent(kat)}` : '/app/living';

  return (
    <>
      <h1>Living</h1>
      <p className="sub">AXIOM Living: inspiration til boligen og overblik over dine egne projekter.</p>
      {q.ok && <div className="ok">{q.ok}</div>}
      {q.fejl && <div className="err">{q.fejl}</div>}

      <div className="admin-tabs">
        <Link href="/app/living" aria-current={!kat ? 'page' : undefined}>Alle</Link>
        {CATEGORIES.map((c) => <Link key={c} href={`/app/living?kategori=${encodeURIComponent(c)}`} aria-current={kat === c ? 'page' : undefined}>{c}</Link>)}
      </div>

      {!articles?.length ? (
        <div className="empty"><b>Ingen artikler</b>{kat ? `Der er endnu ikke udgivet inspirationsartikler i kategorien ${kat}.` : 'Der er endnu ikke udgivet inspirationsartikler.'}</div>
      ) : (
        <div className="grid3" style={{ marginBottom: 24 }}>
          {articles.map((a: any) => (
            <div className="panel" key={a.id} style={{ marginBottom: 0 }}>
              <span className="tag">{a.category}</span>
              <h3 style={{ margin: '8px 0' }}><Link href={`/app/living/${a.slug}`}>{a.title}</Link></h3>
              {a.summary && <p className="sub">{a.summary}</p>}
              <form action={toggleSaved}>
                <input type="hidden" name="article_id" value={a.id} /><input type="hidden" name="back" value={back} />
                <button className="btn ghost small" type="submit">{savedIds.has(a.id) ? 'Fjern fra gemte' : 'Gem'}</button>
              </form>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <h2>Mine renoveringsprojekter</h2>
        {completed.length > 0 && <p className="sub">Gennemførte forbedringer: {completed.length}. Registreret samlet pris: {kr(spent)}.</p>}
        {!projs.length ? <div className="empty"><b>Ingen projekter</b>Registrér idéer, igangværende projekter og gennemførte forbedringer nedenfor.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Projekt</th><th>Status</th><th>Budget</th><th>Faktisk pris</th><th>Gennemført</th><th></th></tr></thead>
            <tbody>{projs.map((p: any) => (
              <tr key={p.id}>
                <td>{p.title}{p.category && <><br /><small className="sub">{p.category}</small></>}{p.notes && <><br /><small className="sub">{p.notes}</small></>}</td>
                <td><span className={`tag ${p.status === 'completed' ? 'active' : 'pending'}`}>{STATUS[p.status] ?? p.status}</span></td>
                <td>{kr(p.budget)}</td><td>{kr(p.actual_cost)}</td><td>{dkDate(p.completed_on)}</td>
                <td><div className="row-actions">
                  <a className="btn ghost small" href={`?rediger=${p.id}#projekt-form`}>Ret</a>
                  <form action={deleteProject}><input type="hidden" name="id" value={p.id} /><button className="btn danger small" type="submit">Slet</button></form>
                </div></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      <div className="panel" id="projekt-form">
        <h2>{editing ? 'Ret projekt' : 'Tilføj projekt'}</h2>
        <form action={saveProject} key={editing?.id ?? 'new'}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="field-row three">
            <label className="fld">Titel<input name="title" required defaultValue={editing?.title ?? ''} /></label>
            <label className="fld">Kategori
              <select name="category" defaultValue={editing?.category ?? ''}><option value="">Ikke angivet</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="fld">Status
              <select name="status" defaultValue={editing?.status ?? 'idea'}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <div className="field-row three">
            <label className="fld">Budget (kr.)<input name="budget" inputMode="decimal" defaultValue={inKr(editing?.budget ?? null)} /></label>
            <label className="fld">Faktisk pris (kr.)<input name="actual_cost" inputMode="decimal" defaultValue={inKr(editing?.actual_cost ?? null)} /></label>
            <label className="fld">Gennemført den<small>Bruges kun, når status er Gennemført</small><input name="completed_on" type="date" defaultValue={editing?.completed_on ?? ''} /></label>
          </div>
          <label className="fld">Noter<textarea name="notes" rows={2} defaultValue={editing?.notes ?? ''} /></label>
          <div className="row-actions">
            <button className="btn" type="submit">{editing ? 'Gem ændringer' : 'Tilføj projekt'}</button>
            {editing && <a className="btn ghost" href="/app/living">Annuller</a>}
          </div>
        </form>
      </div>

      <div className="panel">
        <h2>AI-inspiration: upload billede</h2>
        <div className="banner">Billedanalyse er ikke aktiveret endnu. Du kan uploade billeder nu, men de bliver ikke analyseret, og du får ingen AI-forslag.</div>
        <form action={uploadInspirationImage}>
          <label className="fld">Billede (maks. 10 MB)<input type="file" name="image" accept="image/*" required /></label>
          <button className="btn" type="submit">Upload</button>
        </form>
        {files && files.length > 0 && <ul className="list" style={{ marginTop: 16 }}>{files.filter((f: any) => f.name !== '.emptyFolderPlaceholder').map((f: any) => <li key={f.name}><span>{f.name.replace(/^\d+-/, '')}</span><span className="sub">{dkDate(f.created_at)}</span></li>)}</ul>}
      </div>
    </>
  );
}
