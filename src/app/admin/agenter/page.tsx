import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { aiAvailable } from '@/lib/ai';
import { dkDate } from '@/lib/format';
import { AREAS, CATS } from '@/lib/market';
import ConfirmButton from '@/components/ConfirmButton';
import { saveAgent, runNow, deleteAgent, setReportStatus } from './actions';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */

function Form({ a }: { a?: any }) {
  return (
    <form action={saveAgent}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <label className="fld">Navn<input name="name" defaultValue={a?.name ?? ''} required /></label>
      <fieldset style={{ border: 0, padding: 0 }}><legend><b>Områder</b></legend>
        {AREAS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" name="areas" value={k} defaultChecked={a ? a.region_codes.includes(k) : k === '000'} /> <span>{l}</span></label>)}
      </fieldset>
      <fieldset style={{ border: 0, padding: 0 }}><legend><b>Ejendomskategorier</b></legend>
        {CATS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" name="cats" value={k} defaultChecked={a ? a.categories.includes(k) : k !== '0801'} /> <span>{l}</span></label>)}
      </fieldset>
      <label className="fld">Ekstra instruktion til AI-kommentaren <small>Valgfri</small><textarea name="instruction" rows={2} defaultValue={a?.instruction ?? ''} /></label>
      <div className="field-row">
        <label className="fld">Kør hver (dage)<input name="interval_days" inputMode="numeric" defaultValue={a?.interval_days ?? 7} /></label>
        <label className="fld">Rapport<select name="publish_mode" defaultValue={a?.publish_mode ?? 'draft'}><option value="draft">Gem som kladde, jeg godkender</option><option value="auto">Udgiv automatisk</option></select></label>
      </div>
      <label className="check"><input type="checkbox" name="use_ai" defaultChecked={a?.use_ai} /> <span>Tilføj AI-kommentar (kræver aktiv AI)</span></label>
      <label className="check"><input type="checkbox" name="enabled" defaultChecked={a?.enabled} /> <span>Kør automatisk efter tidsplan</span></label>
      <button className="btn" type="submit">{a ? 'Gem' : 'Opret agent'}</button>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [{ data: agents }, { data: runs }, { data: drafts }] = await Promise.all([
    sb.from('ai_agents').select('*').order('created_at'),
    sb.from('agent_runs').select('*, ai_agents(name)').order('created_at', { ascending: false }).limit(15),
    sb.from('market_reports').select('id, title, status, created_at').is('member_id', null).order('created_at', { ascending: false }).limit(15),
  ]);
  return (
    <>
      {sp.ok && <div className="ok">{sp.ok}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}
      <div className="panel">
        <h2>Agenter</h2>
        <p className="muted">En markedsagent henter tal fra Danmarks Statistik (gratis) og laver en rapport med kilde og dato. AI-kommentar er valgfri og kræver en AI-nøgle. AI er lige nu <b>{aiAvailable() ? 'aktiv' : 'ikke aktiv'}</b>. Automatisk kørsel kræver miljøvariablen CRON_SECRET i Vercel.</p>
        {(agents ?? []).map((a: any) => (
          <details key={a.id} style={{ borderTop: '1px solid var(--line, #e6e2d9)', padding: '12px 0' }}>
            <summary><b>{a.name}</b> <span className={`tag ${a.enabled ? 'active' : 'off'}`}>{a.enabled ? 'Kører efter tidsplan' : 'Manuel'}</span> <small className="muted">Sidst kørt {a.last_run_at ? dkDate(a.last_run_at) : 'aldrig'}</small></summary>
            <Form a={a} />
            <form action={runNow} style={{ marginTop: 8 }}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">Kør nu</button>
              <ConfirmButton className="btn ghost btn-gap" formAction={deleteAgent} message="Slet agenten og dens kørselslog?">Slet</ConfirmButton></form>
          </details>
        ))}
        <h3>Ny agent</h3>
        <Form />
      </div>
      <div className="panel">
        <h2>Rapporter fra agenter</h2>
        {(drafts ?? []).length === 0 ? <p className="muted">Ingen rapporter endnu.</p> : (
          <ul className="list">{(drafts ?? []).map((r: any) => (
            <li key={r.id}><span>{r.title} <small className="muted">{dkDate(r.created_at)}</small></span>
              <form action={setReportStatus}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="publish" value={r.status === 'published' ? '0' : '1'} />
                <button className="btn ghost" type="submit">{r.status === 'published' ? 'Træk tilbage (udgivet)' : 'Udgiv (kladde)'}</button></form></li>))}</ul>
        )}
      </div>
      <div className="panel">
        <h2>Seneste kørsler</h2>
        {(runs ?? []).length === 0 ? <p className="muted">Ingen kørsler endnu.</p> : (
          <ul className="list">{(runs ?? []).map((r: any) => <li key={r.id}><span>{r.ai_agents?.name ?? 'Agent'} · <span className={`tag ${r.status === 'ok' ? 'active' : r.status === 'error' ? 'off' : 'pending'}`}>{r.status}</span> {r.message}</span><small className="muted">{dkDate(r.created_at)}{r.used_ai ? ' · AI brugt' : ''}</small></li>)}</ul>
        )}
      </div>
    </>
  );
}
