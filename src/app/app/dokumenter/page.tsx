import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { aiAvailable } from '@/lib/ai';
import { dkDate } from '@/lib/format';
import { uploadDocument, deleteDocument, toggleAi, analyzeDocument } from './actions';

export const metadata = { title: 'Dokumenter' };

const CATS: [string, string][] = [['koebsaftale', 'Købsaftaler'], ['skoede', 'Skøder'], ['laan', 'Lånedokumenter'], ['forsikring', 'Forsikringspolicer'], ['energimaerke', 'Energimærker'], ['ejerforening', 'Ejerforeningsdokumenter'], ['renovering', 'Renoveringsfakturaer'], ['garanti', 'Garantibeviser'], ['vurdering', 'Boligvurderinger'], ['salg', 'Salgsdokumenter'], ['andet', 'Andet']];
const label = Object.fromEntries(CATS);
const ERR: Record<string, string> = { fil: 'Vælg en fil.', stoerrelse: 'Filen må højst fylde 10 MB.', type: 'Filtypen understøttes ikke. Brug PDF, billede, tekst eller Word.', upload: 'Upload mislykkedes. Prøv igen.', ai: 'AI-analyse kræver AI-samtykke, tilladelse på dokumentet og en aktiv AI-udbyder.' };

export default async function Dokumenter({ searchParams }: { searchParams: Promise<{ kategori?: string; q?: string; gemt?: string; fejl?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  let q = sb.from('documents').select('*').eq('member_id', s.memberId).order('created_at', { ascending: false });
  if (sp.kategori && label[sp.kategori]) q = q.eq('category', sp.kategori);
  if (sp.q) q = q.ilike('title', `%${sp.q.replace(/[%,]/g, '')}%`);
  const { data: docs } = await q;
  const ai = aiAvailable();

  return (
    <>
      <h1>Dokumenter</h1>
      <p className="sub">Dit private dokumentarkiv. Dokumenter er aldrig offentligt tilgængelige.</p>
      {sp.gemt && <div className="ok">Dokumentet er gemt.</div>}
      {sp.fejl && <div className="err" role="alert">{ERR[sp.fejl] ?? 'Der opstod en fejl.'}</div>}

      <div className="panel">
        <h2>Upload</h2>
        <form action={uploadDocument}>
          <div className="field-row">
            <label className="fld">Titel <small>Valgfri</small><input name="title" /></label>
            <label className="fld">Kategori<select name="category" defaultValue={sp.kategori ?? 'andet'}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          </div>
          <label className="fld">Fil <small>PDF, billede, tekst eller Word. Maks. 10 MB.</small><input name="file" type="file" required accept=".pdf,image/*,.txt,.csv,.docx" /></label>
          <label className="check"><input type="checkbox" name="ai" /> <span>AXIOM AI må læse og opsummere dette dokument. Valgfrit. Dokumentet sendes til AI-udbyderen, kun hvis du også har givet AI-samtykke.</span></label>
          <button className="btn" type="submit">Upload</button>
        </form>
      </div>

      <div className="panel">
        <div className="app-top"><h2>Dine dokumenter</h2>
          <form method="get" style={{ display: 'flex', gap: 8 }}>
            <select name="kategori" defaultValue={sp.kategori ?? ''} aria-label="Kategori"><option value="">Alle</option>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input name="q" defaultValue={sp.q ?? ''} placeholder="Søg i titler" aria-label="Søg" />
            <button className="btn ghost small" type="submit">Søg</button>
          </form></div>
        {(docs ?? []).length === 0 ? <div className="empty"><b>Ingen dokumenter</b>Upload skøde, policer og aftaler, så de ligger samlet ét sted.</div> : (
          <ul className="list">
            {(docs ?? []).map((d) => (
              <li key={d.id}>
                <span>
                  <b>{d.title}</b> <span className="tag">{label[d.category]}</span><br />
                  <small className="muted">{dkDate(d.created_at)} · {d.size_bytes ? `${Math.round(d.size_bytes / 1024)} kB` : ''}</small>
                  {d.analysis_summary && <details style={{ marginTop: 8 }}><summary>AI-resumé <span className="tag est">AI-genereret, tjek selv</span></summary><p style={{ whiteSpace: 'pre-wrap' }}>{d.analysis_summary}</p></details>}
                  {d.analysis_status === 'failed' && <small className="muted"><br />Analysen mislykkedes.</small>}
                </span>
                <span className="row-actions">
                  <Link className="btn ghost small" href={`/app/dokumenter/download?id=${d.id}`}>Download</Link>
                  <form action={toggleAi}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="allow" value={d.ai_analysis_allowed ? '0' : '1'} /><button className="btn ghost small" type="submit">{d.ai_analysis_allowed ? 'Træk AI-tilladelse tilbage' : 'Tillad AI'}</button></form>
                  {d.ai_analysis_allowed && ai && <form action={analyzeDocument}><input type="hidden" name="id" value={d.id} /><button className="btn small" type="submit">Analysér</button></form>}
                  <form action={deleteDocument}><input type="hidden" name="id" value={d.id} /><button className="btn danger small" type="submit">Slet</button></form>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!ai && <p className="muted" style={{ fontSize: '.88rem' }}>AI-analyse er ikke aktiveret endnu (AI-udbyder er ikke konfigureret).</p>}
      </div>
    </>
  );
}
