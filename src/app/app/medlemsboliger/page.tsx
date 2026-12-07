import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate, num } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import { publishListing, withdrawListing, showInterest } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Medlemsboliger' };
const TYPE: Record<string, string> = { ejerlejlighed: 'Ejerlejlighed', villa: 'Villa', raekkehus: 'Rækkehus', andelsbolig: 'Andelsbolig', fritidshus: 'Fritidshus', andet: 'Andet' };

export default async function Medlemsboliger({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [props, mine, others, myInterests] = await Promise.all([
    sb.from('properties').select('id, address').eq('member_id', s.memberId).order('is_primary', { ascending: false }),
    sb.from('member_listings').select('*').eq('member_id', s.memberId),
    sb.from('member_listings').select('*').eq('status', 'active').neq('member_id', s.memberId).order('created_at', { ascending: false }).limit(100),
    sb.from('listing_interests').select('listing_id').eq('member_id', s.memberId),
  ]);
  const myList = mine.data ?? [];
  const listed = new Set(myList.map((l) => l.property_id));
  const free = (props.data ?? []).filter((p) => !listed.has(p.id));
  const interested = new Set((myInterests.data ?? []).map((i) => i.listing_id));
  const ints = myList.length ? (await sb.from('listing_interests').select('listing_id, message, created_at').in('listing_id', myList.map((l) => l.id)).order('created_at', { ascending: false })).data ?? [] : [];
  const addrOf = new Map((props.data ?? []).map((p) => [p.id, p.address]));

  return (
    <>
      <h1>Medlemsboliger</h1>
      <p className="sub">Vis din bolig for andre medlemmer, hvis du overvejer et salg, eller se hvad andre medlemmer har lagt op.</p>
      <div className="banner">
        Her vises kun område, boligtype og nøgletal. Din adresse deles ikke. Når et medlem viser interesse, kontakter AXIOM dig først, og du bestemmer, om der sker mere. Salg og køb af en bolig formidles af en autoriseret ejendomsmægler, ikke direkte på platformen, og intet her er en garanti for salg eller pris.
      </div>
      {sp.ok && <div className="ok">{sp.ok === '3' ? 'Din interesse er sendt til AXIOM.' : sp.ok === '2' ? 'Boligen er ikke længere synlig.' : 'Din bolig er nu synlig for andre medlemmer.'}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}

      <div className="panel">
        <h2>Mine boliger</h2>
        {myList.map((l) => (
          <div key={l.id} style={{ borderBottom: '1px solid var(--line, #e6e2d9)', padding: '12px 0' }}>
            <b>{addrOf.get(l.property_id) ?? 'Bolig'}</b> <span className="tag active">Synlig</span>
            <p className="muted">Vises som: {[l.postal_code, l.city].filter(Boolean).join(' ')} · {TYPE[l.property_type ?? ''] ?? 'Bolig'}{l.area_m2 ? ` · ${num(l.area_m2)} m²` : ''}{l.asking_price ? ` · ønsket pris ${kr(l.asking_price)}` : ''}</p>
            {ints.filter((i) => i.listing_id === l.id).length > 0 && (
              <p><b>{ints.filter((i) => i.listing_id === l.id).length}</b> medlem(mer) har vist interesse. AXIOM kontakter dig, før noget deles.</p>
            )}
            <form action={withdrawListing}><input type="hidden" name="id" value={l.id} />
              <ConfirmButton className="btn ghost" formAction={withdrawListing} message="Fjern boligen fra Medlemsboliger? Eksisterende interesse slettes.">Fjern fra Medlemsboliger</ConfirmButton>
            </form>
          </div>
        ))}
        {free.length > 0 ? (
          <form action={publishListing} style={{ marginTop: 16 }}>
            <h3>Gør en bolig synlig</h3>
            <label className="fld">Bolig<select name="property_id" required>{free.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}</select></label>
            <label className="fld">Ønsket pris (kr.) <small>Valgfrit</small><input name="asking_price" inputMode="numeric" /></label>
            <label className="fld">Beskrivelse <small>Valgfrit. Skriv ikke adresse eller navn.</small><textarea name="note" rows={3} maxLength={600} /></label>
            <label className="check"><input type="checkbox" name="consent" /> <span>Jeg vil gerne have, at andre AXIOM-medlemmer kan se boligens område, type og nøgletal, og at AXIOM kontakter mig, hvis nogen viser interesse. Jeg kan fjerne boligen igen, når som helst.</span></label>
            <button className="btn" type="submit">Gør synlig</button>
          </form>
        ) : (props.data ?? []).length === 0 ? <p className="muted">Du har ingen boliger endnu. Tilføj en under Min bolig.</p> : null}
      </div>

      <div className="panel">
        <h2>Boliger fra andre medlemmer</h2>
        {(others.data ?? []).length === 0 && <p className="muted">Der er ingen boliger endnu.</p>}
        {(others.data ?? []).map((l) => (
          <div key={l.id} style={{ borderBottom: '1px solid var(--line, #e6e2d9)', padding: '12px 0' }}>
            <b>{[l.postal_code, l.city].filter(Boolean).join(' ') || 'Område ikke oplyst'}</b> · {TYPE[l.property_type ?? ''] ?? 'Bolig'}
            <p className="muted">{[l.area_m2 ? `${num(l.area_m2)} m²` : null, l.rooms ? `${num(l.rooms)} værelser` : null, l.floor != null ? `${l.floor}. sal` : null, l.energy_label ? `energimærke ${l.energy_label}` : null].filter(Boolean).join(' · ')}{l.asking_price ? ` · ønsket pris ${kr(l.asking_price)}` : ''} · {dkDate(l.created_at)}</p>
            {l.note && <p>{l.note}</p>}
            {interested.has(l.id) ? <span className="tag pending">Interesse sendt</span> : (
              <form action={showInterest}>
                <input type="hidden" name="listing_id" value={l.id} />
                <label className="fld">Besked til AXIOM <small>Valgfrit</small><input name="message" maxLength={600} /></label>
                <label className="check"><input type="checkbox" name="consent" /> <span>AXIOM må kontakte mig om denne bolig. Ejeren får ikke mit navn eller mine oplysninger.</span></label>
                <button className="btn ghost" type="submit">Vis interesse</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
