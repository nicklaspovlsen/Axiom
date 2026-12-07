import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { setInterestStatus } from './actions';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */
const ST: Record<string, string> = { new: 'Ny', in_contact: 'I kontakt', closed: 'Afsluttet', declined: 'Afvist' };

export default async function Page() {
  await requireStaff();
  const sb = await supabaseServer();
  const { data } = await sb.from('listing_interests')
    .select('id, status, message, created_at, member_listings(postal_code, city, property_type, properties(address), members(profiles(full_name))), members(profiles(full_name))')
    .order('created_at', { ascending: false }).limit(200);
  const rows: any[] = data ?? [];
  return (
    <div className="panel">
      <h2>Interesse i medlemsboliger</h2>
      <p className="muted">Kontakt ejeren først. Del intet med den interesserede, før ejeren har sagt ja.</p>
      {rows.length === 0 ? <p className="muted">Ingen henvendelser endnu.</p> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Bolig</th><th>Ejer</th><th>Interesseret</th><th>Besked</th><th>Status</th><th>Dato</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{r.member_listings?.properties?.address ?? '–'}</td>
              <td>{r.member_listings?.members?.profiles?.full_name ?? '–'}</td>
              <td>{r.members?.profiles?.full_name ?? '–'}</td>
              <td>{r.message ?? '–'}</td>
              <td><form action={setInterestStatus} style={{ display: 'flex', gap: 6 }}><input type="hidden" name="id" value={r.id} />
                <select name="status" defaultValue={r.status}>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <button className="btn ghost" type="submit">Gem</button></form></td>
              <td>{dkDate(r.created_at)}</td>
            </tr>))}</tbody>
        </table></div>)}
    </div>
  );
}
