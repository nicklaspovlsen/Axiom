import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface Log { id: number; actor_id: string | null; action: string; entity: string | null; entity_id: string | null; details: unknown; created_at: string }

const stamp = (d: string) => new Intl.DateTimeFormat('da-DK', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(d));

export default async function LogsPage() {
  await requireAdmin();
  const sb = await supabaseServer();
  const { data } = await sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
  const logs = (data ?? []) as Log[];
  const actorIds = [...new Set(logs.map((l) => l.actor_id).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (actorIds.length) {
    const { data: ps } = await sb.from('profiles').select('id, full_name').in('id', actorIds);
    for (const p of (ps ?? []) as { id: string; full_name: string | null }[]) names.set(p.id, p.full_name ?? 'Uden navn');
  }

  return (
    <>
      <h1>Logs</h1>
      <p className="sub">De seneste 200 handlinger i administrationen.</p>
      <div className="panel">
        {logs.length === 0 ? (
          <div className="empty"><b>Ingen loghændelser</b>Der er ikke registreret nogen handlinger endnu.</div>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Tidspunkt</th><th>Udført af</th><th>Handling</th><th>Entitet</th><th>Detaljer</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{stamp(l.created_at)}</td>
                    <td>{l.actor_id ? names.get(l.actor_id) ?? 'Ukendt bruger' : 'System'}</td>
                    <td><code>{l.action}</code></td>
                    <td>{l.entity ?? '–'}{l.entity_id ? <><br /><small className="muted">{l.entity_id}</small></> : null}</td>
                    <td><pre className="adm-json">{JSON.stringify(l.details, null, 1)}</pre></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
