import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { dkDate } from '@/lib/format';
import { MEMBER_STATUS, SUB_STATUS, tagClass, tenure } from '../_core/labels';
import { loadEmails } from '../_core/emails';

export const dynamic = 'force-dynamic';
const LIMIT = 200;

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireStaff();
  const { q = '', status = '' } = await searchParams;
  const sb = await supabaseServer();
  const emails = await loadEmails();
  const term = q.trim().toLowerCase();

  let userFilter: string[] | null = null;
  if (term) {
    const ids = new Set<string>();
    const safe = term.replace(/[%,()]/g, ' ');
    const { data: byName } = await sb.from('profiles').select('id').or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`).limit(500);
    (byName ?? []).forEach((p: { id: string }) => ids.add(p.id));
    emails?.forEach((e, id) => { if (e.toLowerCase().includes(term)) ids.add(id); });
    userFilter = [...ids];
  }

  let rows: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  let error: string | null = null;
  if (!userFilter || userFilter.length) {
    let query = sb.from('members').select('id, user_id, status, joined_at, canceled_at, created_at, profiles(full_name, phone)')
      .order('created_at', { ascending: false }).limit(LIMIT);
    if (status && MEMBER_STATUS[status]) query = query.eq('status', status);
    if (userFilter) query = query.in('user_id', userFilter);
    const r = await query;
    rows = r.data ?? []; error = r.error?.message ?? null;
  }

  const memberIds = rows.map((m) => m.id);
  const subByMember = new Map<string, { status: string; plan: string | null }>();
  if (memberIds.length) {
    const { data: subs } = await sb.from('subscriptions').select('member_id, status, created_at, membership_plans(name)')
      .in('member_id', memberIds).order('created_at', { ascending: false });
    (subs ?? []).forEach((s: any) => { if (!subByMember.has(s.member_id)) subByMember.set(s.member_id, { status: s.status, plan: s.membership_plans?.name ?? null }); }); // eslint-disable-line @typescript-eslint/no-explicit-any
  }

  return (
    <>
      <form className="filter-row" method="get">
        <label className="fld">Søg på navn, telefon eller e-mail<input name="q" defaultValue={q} type="search" /></label>
        <label className="fld">Medlemsstatus
          <select name="status" defaultValue={status}>
            <option value="">Alle</option>
            {Object.entries(MEMBER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <button className="btn small" type="submit">Søg</button>
        {(q || status) && <Link className="btn ghost small" href="/admin/medlemmer">Nulstil</Link>}
      </form>
      {term && !emails && <div className="banner">Søgning på e-mail er ikke tilgængelig (service-role-nøglen er ikke sat). Der søges kun på navn og telefon.</div>}
      {error && <div className="err">{error}</div>}
      <div className="panel">
        {rows.length === 0 ? (
          <div className="empty"><b>Ingen medlemmer</b>Ingen medlemmer matcher søgningen.</div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>Navn</th><th>E-mail</th><th>Status</th><th>Tilmeldt</th><th>Anciennitet</th><th>Abonnement</th></tr></thead>
                <tbody>
                  {rows.map((m) => {
                    const sub = subByMember.get(m.id);
                    return (
                      <tr key={m.id}>
                        <td><Link href={`/admin/medlemmer/${m.id}`}>{m.profiles?.full_name ?? '(uden navn)'}</Link></td>
                        <td>{emails?.get(m.user_id) ?? '–'}</td>
                        <td><span className={`tag ${tagClass(m.status)}`}>{MEMBER_STATUS[m.status] ?? m.status}</span></td>
                        <td>{dkDate(m.joined_at)}</td>
                        <td>{tenure(m.joined_at, m.canceled_at)}</td>
                        <td>{sub ? <><span className={`tag ${tagClass(sub.status)}`}>{SUB_STATUS[sub.status] ?? sub.status}</span> {sub.plan}</> : <span className="tag off">Intet</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="admin-core-note">Viser op til {LIMIT} medlemmer, nyeste først. Anciennitet er tid siden tilmelding (joined_at), eller til opsigelse.{!emails && ' E-mail vises ikke, fordi service-role-nøglen ikke er sat.'}</p>
          </>
        )}
      </div>
    </>
  );
}
