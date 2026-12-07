import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import GroupTabs from '@/components/GroupTabs';
import { ADMIN_GROUPS } from '@/lib/nav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  // Rådgivere ser kun sider de har adgang til. Admin-siderne håndhæver selv requireAdmin().
  const groups = ADMIN_GROUPS
    .map((g) => ({ label: g.label, items: g.items.filter((i) => s.role === 'admin' || i.staff).map(({ href, label }) => ({ href, label })) }))
    .filter((g) => g.items.length > 0);
  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 40 }}>
      <div className="admin-head">
        <h1>Administration</h1>
        <Link href="/app">← Tilbage til min side</Link>
      </div>
      <GroupTabs groups={groups} />
      {children}
    </div>
  );
}
