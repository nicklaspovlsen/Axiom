import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getSetting } from '@/lib/settings';
import { dkDate, kr } from '@/lib/format';
import { requestSale } from './actions';

export const dynamic = 'force-dynamic';

const STEPS: [string, string][] = [
  ['requested', 'Anmodet'], ['valuation', 'Vurdering'], ['preparation', 'Forberedelse'], ['listed', 'Til salg'],
  ['offers', 'Bud'], ['sold', 'Solgt'], ['handover', 'Overtagelse'], ['completed', 'Afsluttet'],
];
const LABEL = new Map<string, string>([...STEPS, ['canceled', 'Annulleret']]);
const KIND: Record<string, string> = {
  viewing: 'Fremvisning', buyer_interest: 'Køberinteresse', offer: 'Bud', negotiation: 'Forhandling',
  document: 'Dokument', milestone: 'Milepæl', note: 'Note',
};

export default async function SaelgPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();

  const [{ data: props }, { data: sales }, { data: benefits }, terms] = await Promise.all([
    sb.from('properties').select('id, address, postal_code, city').eq('member_id', s.memberId).order('is_primary', { ascending: false }),
    sb.from('property_sales').select('id, property_id, status, visibility, asking_price, notes, created_at').eq('member_id', s.memberId).order('created_at', { ascending: false }),
    sb.from('loyalty_benefits').select('id, title, status').eq('member_id', s.memberId),
    getSetting<{ approved?: boolean; text?: string }>('sale.terms', { approved: false, text: '' }),
  ]);
  const saleIds = (sales ?? []).map((x) => x.id);
  const { data: acts } = saleIds.length
    ? await sb.from('sale_activities').select('id, sale_id, kind, title, detail, occurred_at').in('sale_id', saleIds).order('occurred_at', { ascending: false })
    : { data: [] as { id: string; sale_id: string; kind: string; title: string; detail: string | null; occurred_at: string }[] };
  const addr = new Map((props ?? []).map((p) => [p.id, `${p.address}${p.postal_code ? `, ${p.postal_code}` : ''} ${p.city ?? ''}`.trim()]));

  return (
    <>
      <h1>AXIOM Sell</h1>
      <p className="sub">Bestil en salgsvurdering eller et møde med en ejendomsmægler, og følg din salgssag.</p>
      {sp.ok && <div className="ok">Din anmodning er registreret. En rådgiver vender tilbage.</div>}
      {sp.err && <div className="err">{sp.err}</div>}

      <div className="panel">
        <h2>Dine boliger</h2>
        {(props ?? []).length === 0 ? (
          <div className="empty"><b>Ingen boliger</b>Tilføj en bolig, før du kan anmode om salg.</div>
        ) : (
          <ul className="list">{(props ?? []).map((p) => <li key={p.id}>{addr.get(p.id)}</li>)}</ul>
        )}
      </div>

      {(props ?? []).length > 0 && (
        <div className="panel">
          <h2>Bestil salgsvurdering eller møde</h2>
          <form action={requestSale}>
            <label className="fld">Bolig
              <select name="property_id" required defaultValue="">
                <option value="" disabled>Vælg bolig</option>
                {(props ?? []).map((p) => <option key={p.id} value={p.id}>{addr.get(p.id)}</option>)}
              </select>
            </label>
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
              <legend><b>Hvad ønsker du?</b></legend>
              <label className="check"><input type="radio" name="type" value="valuation" required /> Bestil salgsvurdering</label>
              <label className="check"><input type="radio" name="type" value="meeting" /> Anmod om møde med ejendomsmægler</label>
            </fieldset>
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
              <legend><b>Synlighed</b></legend>
              <label className="check"><input type="radio" name="visibility" value="public" defaultChecked /> Offentligt: boligen kan markedsføres åbent</label>
              <label className="check"><input type="radio" name="visibility" value="discreet" /> Diskret: boligen sælges uden åben markedsføring</label>
            </fieldset>
            <label className="fld">Bemærkninger (valgfri)
              <textarea name="notes" rows={3} maxLength={2000} />
            </label>
            <button className="btn" type="submit">Send anmodning</button>
          </form>
          <p className="sub" style={{ marginTop: 14, marginBottom: 0 }}>Eksterne omkostninger og markedsføringsudgifter fremgår altid tydeligt i salgssagen.</p>
        </div>
      )}

      <div className="panel">
        <h2>Dine salgssager</h2>
        {(sales ?? []).length === 0 ? (
          <div className="empty"><b>Ingen salgssager</b>Når du har sendt en anmodning, vises sagen og dens forløb her.</div>
        ) : (
          (sales ?? []).map((x) => {
            const idx = STEPS.findIndex(([k]) => k === x.status);
            const list = (acts ?? []).filter((a) => a.sale_id === x.id);
            return (
              <div key={x.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 16, marginTop: 16 }}>
                <h3>{addr.get(x.property_id) ?? 'Bolig'}</h3>
                <p>
                  <span className={`tag ${x.status === 'canceled' ? 'off' : 'pending'}`}>{LABEL.get(x.status) ?? x.status}</span>{' '}
                  <span className="tag">{x.visibility === 'discreet' ? 'Diskret' : 'Offentligt'}</span>{' '}
                  <small className="muted">Oprettet {dkDate(x.created_at)}</small>
                </p>
                {x.status !== 'canceled' && (
                  <ol className="list" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} aria-label="Trin">
                    {STEPS.map(([k, l], i) => (
                      <li key={k} style={{ border: 0, padding: 0 }}><span className={`tag ${i <= idx ? 'active' : 'off'}`}>{l}</span></li>
                    ))}
                  </ol>
                )}
                {x.asking_price != null && <p>Udbudspris: <b>{kr(Number(x.asking_price))}</b></p>}
                {x.notes && <p style={{ whiteSpace: 'pre-wrap' }}><small className="muted">{x.notes}</small></p>}
                <h3>Tidslinje</h3>
                {list.length === 0 ? (
                  <div className="empty"><b>Ingen aktiviteter endnu</b>Aktiviteter fra din rådgiver vises her.</div>
                ) : (
                  <ul className="list">
                    {list.map((a) => (
                      <li key={a.id}>
                        <div><b>{a.title}</b> <span className="tag">{KIND[a.kind] ?? a.kind}</span>{a.detail && <><br /><small className="muted">{a.detail}</small></>}</div>
                        <small className="muted">{dkDate(a.occurred_at)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="panel">
        <h2>Dine salgsfordele</h2>
        {(benefits ?? []).length === 0 ? (
          <div className="empty"><b>Ingen salgsfordele registreret</b>Der er ikke tildelt fordele til din konto.</div>
        ) : (
          <ul className="list">
            {(benefits ?? []).map((b) => <li key={b.id}><span>{b.title}</span><span className="tag">{b.status === 'earned' ? 'Optjent' : b.status === 'used' ? 'Brugt' : 'Udløbet'}</span></li>)}
          </ul>
        )}
        {terms?.approved
          ? <p style={{ whiteSpace: 'pre-wrap' }}>{terms.text}</p>
          : <p>Betingelserne er ikke endelige, og der gives ingen garanti.</p>}
        <p className="sub" style={{ marginBottom: 0 }}>Eksterne omkostninger og markedsføringsudgifter er ikke en del af en eventuel fordel og fremgår altid tydeligt i salgssagen.</p>
      </div>

      <Link className="btn ghost" href="/app/dokumenter?kategori=salg">Se salgsdokumenter</Link>
    </>
  );
}
