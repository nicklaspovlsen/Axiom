import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { dkDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
/* eslint-disable @typescript-eslint/no-explicit-any */

export default async function Page() {
  await requireStaff();
  const sb = await supabaseServer();
  const { data } = await sb.from('sale_shares').select('id, token, expires_at, revoked_at, opened_at, created_at, snapshot, partners(name), properties(address), members(profiles(full_name))').order('created_at', { ascending: false }).limit(200);
  const rows: any[] = data ?? [];
  return (
    <div className="panel">
      <h2>Datapakker til mæglere</h2>
      <p className="muted">Link sendes til mægleren af en rådgiver. Pakken indeholder kun det, medlemmet har valgt at dele, og kan trækkes tilbage af medlemmet.</p>
      {rows.length === 0 ? <p className="muted">Ingen datapakker endnu.</p> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Bolig</th><th>Medlem</th><th>Mægler</th><th>Delt</th><th>Status</th><th>Link</th></tr></thead>
          <tbody>{rows.map((r) => {
            const dead = r.revoked_at || new Date(r.expires_at).getTime() < Date.now();
            return (<tr key={r.id}>
              <td>{r.properties?.address ?? '–'}</td><td>{r.members?.profiles?.full_name ?? '–'}</td><td>{r.partners?.name ?? '–'}</td>
              <td>{((r.snapshot?.shared as string[]) ?? []).join(', ') || '–'}</td>
              <td>{r.revoked_at ? 'Trukket tilbage' : dead ? 'Udløbet' : r.opened_at ? `Åbnet ${dkDate(r.opened_at)}` : `Gyldig til ${dkDate(r.expires_at)}`}</td>
              <td>{dead ? '–' : <input readOnly value={`${env.siteUrl}/del/${r.token}`} style={{ width: 260 }} onFocus={undefined} />}</td>
            </tr>);
          })}</tbody>
        </table></div>)}
    </div>
  );
}
