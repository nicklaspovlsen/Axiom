import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { markRead, markAllRead } from './actions';

export const dynamic = 'force-dynamic';

export default async function NotifikationerPage() {
  const s = await requireMember();
  const sb = await supabaseServer();
  const { data } = await sb.from('notifications').select('id, kind, title, body, link, read_at, created_at')
    .eq('member_id', s.memberId).order('created_at', { ascending: false }).limit(100);
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <>
      <div className="app-top">
        <div>
          <h1>Notifikationer</h1>
          <p className="sub">Beskeder om din bolig og dit medlemskab.</p>
        </div>
        {unread > 0 && (
          <form action={markAllRead}><button className="btn ghost small" type="submit">Markér alle som læst ({unread})</button></form>
        )}
      </div>
      <div className="panel">
        {(data ?? []).length === 0 ? (
          <div className="empty"><b>Ingen notifikationer</b>Du har ikke modtaget nogen notifikationer endnu.</div>
        ) : (
          <ul className="list">
            {(data ?? []).map((n) => (
              <li key={n.id}>
                <div>
                  <b>{n.title}</b> {!n.read_at && <span className="tag pending">Ny</span>}
                  {n.body && <><br /><span>{n.body}</span></>}
                  <br /><small className="muted">{dkDate(n.created_at)}</small>
                  {n.link && n.link.startsWith('/') && <> · <Link href={n.link}>Åbn</Link></>}
                </div>
                {!n.read_at && (
                  <form action={markRead}><input type="hidden" name="id" value={n.id} /><button className="btn ghost small" type="submit">Markér som læst</button></form>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
