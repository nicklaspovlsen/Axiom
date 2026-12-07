import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import { integrationStatuses } from '@/lib/env';
import { kr, dkDate, num } from '@/lib/format';
import Chart from '@/components/Chart';
import { AREAS, CATS, SOURCE, priceIndex, latest, quarterLabel } from '@/lib/market';

export const dynamic = 'force-dynamic';

interface Section { heading?: string; body?: string; source?: string; source_date?: string }

export default async function Boligmarkedet({ searchParams }: { searchParams: Promise<{ omraade?: string }> }) {
  const sp = await searchParams;
  const area = AREAS.some(([k]) => k === sp.omraade) ? sp.omraade! : '000';
  const idx = await priceIndex([area], ['0111', '2103']);
  const s = await requireMember();
  const sb = await supabaseServer();
  const { data: reports } = await sb.from('market_reports').select('*').eq('status', 'published')
    .or(`member_id.is.null,member_id.eq.${s.memberId}`).order('published_at', { ascending: false, nullsFirst: false });
  const prop = await primaryProperty(sb, s.memberId);
  const { data: comps } = prop
    ? await sb.from('property_transactions').select('*').eq('property_id', prop.id).eq('kind', 'comparable').order('sale_date', { ascending: false })
    : { data: [] as any[] };
  const md = integrationStatuses().find((i) => i.key === 'market_data');

  return (
    <>
      <h1>Boligmarkedet</h1>
      <p className="sub">Markedsrapporter og sammenlignelige handler. Alle faktuelle oplysninger vises med kilde og dato.</p>

      <div className="panel">
        <h2>Prisudvikling (Danmarks Statistik)</h2>
        <form method="get" style={{ marginBottom: 12 }}>
          <label className="fld">Område<select name="omraade" defaultValue={area}>{AREAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <button className="btn ghost" type="submit">Vis</button>
        </form>
        {!idx || idx.length === 0 ? (
          <div className="empty"><b>Tallene kunne ikke hentes lige nu</b>Prøv igen om lidt.</div>
        ) : (['0111', '2103'] as const).map((c) => {
          const pts = idx.filter((r) => r.cat === c && r.unit === 'index').sort((a, b) => a.quarter.localeCompare(b.quarter)).slice(-24).map((r) => ({ label: quarterLabel(r.quarter), value: r.value }));
          const yoy = latest(idx, area, c, 'yoy'); const last = latest(idx, area, c, 'index');
          return (
            <div key={c} style={{ marginBottom: 20 }}>
              <h3>{CATS.find(([k]) => k === c)?.[1]}</h3>
              {last && <p>Indeks <b>{last.value.toFixed(1).replace('.', ',')}</b> i {quarterLabel(last.quarter)}{yoy ? `, ${yoy.value >= 0 ? '+' : ''}${yoy.value.toFixed(1).replace('.', ',')} % ift. samme kvartal året før` : ''}.</p>}
              <Chart points={pts} unit="" ariaLabel={`Prisindeks for ${CATS.find(([k]) => k === c)?.[1]}`} />
            </div>
          );
        })}
        <small className="sub">Kilde: {SOURCE}. De seneste fire kvartaler er foreløbige. Indekset viser udvikling på tværs af området, ikke prisen på din bolig, og er ikke en vurdering.</small>
      </div>

      {!reports?.length ? (
        <div className="empty">
          <b>Ingen markedsrapporter endnu</b>
          Markedsrapporter kræver en aktiv datakilde. {md?.state === 'active' ? 'Datakilden er aktiv, men der er endnu ikke udgivet en rapport til dig.' : 'Der er ingen aktiv datakilde (status: ikke koblet til). ' + (md?.note ?? '')}
          {md && md.state !== 'active' && md.missing.length > 0 && <> Mangler: {md.missing.join(', ')}.</>}
        </div>
      ) : reports.map((r: any) => {
        const sections: Section[] = Array.isArray(r.sections) ? r.sections : [];
        return (
          <div className="panel" key={r.id}>
            <h2>{r.title}</h2>
            <p className="sub" style={{ marginBottom: 12 }}>
              {r.region ? `${r.region} · ` : ''}{r.period_start || r.period_end ? `Periode ${dkDate(r.period_start)} – ${dkDate(r.period_end)} · ` : ''}
              Udgivet {dkDate(r.published_at)} · {r.member_id ? 'Din rapport' : 'Generel rapport'}
            </p>
            {!sections.length && <div className="empty"><b>Ingen afsnit</b>Rapporten har ikke noget indhold.</div>}
            {sections.map((sec, i) => (
              <div key={i} style={{ marginBottom: 16 }}>
                {sec.heading && <h3>{sec.heading}</h3>}
                {sec.body && <p style={{ whiteSpace: 'pre-wrap' }}>{sec.body}</p>}
                <small className="sub">
                  {sec.source ? <>Kilde: {sec.source}{sec.source_date ? `, ${dkDate(sec.source_date)}` : ''}</> : <span className="tag pending">Kilde mangler</span>}
                </small>
              </div>
            ))}
          </div>
        );
      })}

      <div className="panel">
        <h2>Sammenlignelige handler</h2>
        {!prop ? (
          <div className="empty"><b>Ingen primær bolig</b>Tilføj din bolig for at se sammenlignelige handler.</div>
        ) : !comps?.length ? (
          <div className="empty"><b>Ingen sammenlignelige handler</b>Der er ikke registreret handler for din bolig. De kan tilføjes af din rådgiver eller en aktiv datakilde.</div>
        ) : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Adresse</th><th>Handelsdato</th><th>Pris</th><th>Areal</th><th>Kilde</th></tr></thead>
            <tbody>{comps.map((c: any) => (
              <tr key={c.id}>
                <td>{c.address ?? '–'}</td><td>{dkDate(c.sale_date)}</td><td>{kr(c.price)}</td>
                <td>{c.area_m2 != null ? `${num(Number(c.area_m2))} m²` : '–'}</td>
                <td>{c.source}{c.source_date ? `, ${dkDate(c.source_date)}` : ''}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
