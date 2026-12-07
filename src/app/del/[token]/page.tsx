import { notFound } from 'next/navigation';
import { supabaseService } from '@/lib/supabase/admin';
import { dkDate, kr, num } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Boligoplysninger', robots: { index: false, follow: false } };
/* eslint-disable @typescript-eslint/no-explicit-any */
const TYPE: Record<string, string> = { ejerlejlighed: 'Ejerlejlighed', villa: 'Villa', raekkehus: 'Rækkehus', andelsbolig: 'Andelsbolig', fritidshus: 'Fritidshus', andet: 'Andet' };
const COND: Record<string, string> = { daarlig: 'Dårlig', middel: 'Middel', god: 'God', meget_god: 'Meget god' };

// Privat, tidsbegrænset side til en samarbejdsmægler. Indeholder kun det, medlemmet har valgt at dele.
export default async function Share({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  const sb = supabaseService();
  const { data: sh } = await sb.from('sale_shares').select('*').eq('token', token).maybeSingle();
  if (!sh || sh.revoked_at || new Date(sh.expires_at).getTime() < Date.now()) {
    return <main className="wrap" style={{ padding: '80px 0' }}><h1>Linket er ikke længere gyldigt</h1><p>Ejeren har trukket oplysningerne tilbage, eller linket er udløbet. Bed ejeren om et nyt.</p></main>;
  }
  if (!sh.opened_at) await sb.from('sale_shares').update({ opened_at: new Date().toISOString() }).eq('id', sh.id);

  const snap = sh.snapshot as any;
  let photo: string | null = null;
  if (sh.include_photo) {
    const { data: p } = await sb.from('properties').select('image_path').eq('id', sh.property_id).single();
    if (p?.image_path) photo = (await sb.storage.from('documents').createSignedUrl(p.image_path, 3600)).data?.signedUrl ?? null;
  }
  const docs = sh.document_ids?.length ? (await sb.from('documents').select('id, title, category, storage_path').in('id', sh.document_ids).eq('member_id', sh.member_id)).data ?? [] : [];
  const links = await Promise.all(docs.map(async (d: any) => ({ ...d, url: (await sb.storage.from('documents').createSignedUrl(d.storage_path, 3600)).data?.signedUrl ?? null })));
  const pr = snap.property; const reno = ((snap.renovations as { note?: string }[] | undefined) ?? []).map((r) => r.note).filter(Boolean);
  const row = (k: string, v: any) => (v == null || v === '' ? null : <tr key={k}><th style={{ textAlign: 'left', paddingRight: 24 }}>{k}</th><td>{String(v)}</td></tr>);

  return (
    <main className="wrap" style={{ padding: '48px 0', maxWidth: 820 }}>
      <p className="muted">Delt af ejeren via AXIOM. Gyldigt til {dkDate(sh.expires_at)}. Brug kun oplysningerne til den salgsvurdering, ejeren har bedt om.</p>
      <h1>{pr?.address ? `${pr.address}${pr.postal_code ? `, ${pr.postal_code} ${pr.city ?? ''}` : ''}` : 'Boligoplysninger'}</h1>
      {photo && <img src={photo} alt="Boligen" style={{ maxWidth: '100%', borderRadius: 8, margin: '16px 0' }} />}
      {snap.contact && <section className="panel"><h2>Ejer</h2><table><tbody>{row('Navn', snap.contact.name)}{row('E-mail', snap.contact.email)}{row('Telefon', snap.contact.phone)}</tbody></table></section>}
      {pr && <section className="panel"><h2>Bolig</h2><table><tbody>
        {row('Type', TYPE[pr.property_type] ?? pr.property_type)}{row('Boligareal', pr.area_m2 ? `${num(pr.area_m2)} m²` : null)}{row('Værelser', pr.rooms)}{row('Etage', pr.floor)}
        {row('Elevator', pr.has_elevator ? 'Ja' : null)}{row('Altan/terrasse', pr.has_balcony ? 'Ja' : null)}{row('Energimærke', pr.energy_label)}{row('Stand (ejerens vurdering)', COND[pr.condition] ?? null)}
        {row('Ejerudgift pr. måned', pr.monthly_owner_cost ? kr(pr.monthly_owner_cost) : null)}
      </tbody></table></section>}
      {snap.purchase && <section className="panel"><h2>Køb</h2><table><tbody>{row('Købsdato', snap.purchase.date ? dkDate(snap.purchase.date) : null)}{row('Købspris', snap.purchase.price ? kr(snap.purchase.price) : null)}</tbody></table></section>}
      {reno.length > 0 && <section className="panel"><h2>Renoveringer (ejerens egne noter)</h2><ul>{reno.map((n, i) => <li key={i} style={{ whiteSpace: 'pre-wrap' }}>{n}</li>)}</ul></section>}
      {links.length > 0 && <section className="panel"><h2>Dokumenter</h2><ul>{links.map((d: any) => <li key={d.id}>{d.url ? <a href={d.url} target="_blank" rel="noreferrer">{d.title}</a> : d.title} <small className="muted">({d.category})</small></li>)}</ul><p className="muted">Links til dokumenter virker i en time. Genindlæs siden for nye.</p></section>}
      <p className="muted">Oplysningerne er indtastet af ejeren og ikke kontrolleret af AXIOM. Tjek dem mod officielle kilder.</p>
    </main>
  );
}
