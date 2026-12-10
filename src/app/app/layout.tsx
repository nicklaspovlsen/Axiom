import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { getSetting } from '@/lib/settings';
import { SideNav, BottomNav, AiButton } from '@/components/AppNav';
import GroupTabs from '@/components/GroupTabs';
import { MEMBER_GROUPS } from '@/lib/nav';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const [{ count: unread }, requireActive] = await Promise.all([
    sb.from('notifications').select('id', { count: 'exact', head: true }).eq('member_id', s.memberId).is('read_at', null),
    getSetting<boolean>('access.require_active_subscription', false),
  ]);
  const blocked = requireActive && s.status !== 'active' && s.role === 'member';

  return (
    <div className="app">
      <aside className="app-side">
        <Link className="logo" href="/app"><b>AXIOM</b><span>Home Wealth Management</span></Link>
        <SideNav />
        <div className="who">
          {s.fullName ?? s.email}<br />
          {s.role !== 'member' && <><Link href="/admin">Administration</Link><br /></>}
          <Link href="/app/notifikationer">Notifikationer{unread ? ` (${unread})` : ''}</Link><br />
          <form action="/auth/signout" method="post" style={{ display: 'inline' }}><button className="linklike" type="submit">Log ud</button></form>
        </div>
      </aside>
      <div className="app-main">
        {blocked ? (
          <>
            <h1>Aktivér dit medlemskab</h1>
            <div className="banner">Dit medlemskab er ikke aktivt endnu. Platformen åbner, når betalingen er bekræftet. Kontakt os, hvis du mener, det er en fejl.</div>
            <Link className="btn" href="/kontakt">Kontakt AXIOM</Link>
          </>
        ) : (
          <>
            {s.status !== 'active' && (
              <div className="banner">Dit medlemskab er endnu ikke aktivt. Du kan udfylde din profil, men betalingen er ikke bekræftet.</div>
            )}
            <GroupTabs groups={MEMBER_GROUPS} show="sub" />
            {children}
          </>
        )}
      </div>
      <BottomNav />
      <AiButton />
    </div>
  );
}
