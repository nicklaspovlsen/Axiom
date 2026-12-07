import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { AdminTabs, type AdminTab } from '@/components/AdminTabs';

export const dynamic = 'force-dynamic';

const ALL_TABS: (AdminTab & { staff: boolean })[] = [
  { href: '/admin', label: 'Overblik', staff: false },
  { href: '/admin/medlemmer', label: 'Medlemmer', staff: true },
  { href: '/admin/okonomi', label: 'Økonomi', staff: false },
  { href: '/admin/maegler', label: 'Mægler', staff: true },
  { href: '/admin/medlemsboliger', label: 'Medlemsboliger', staff: true },
  { href: '/admin/datapakker', label: 'Datapakker', staff: true },
  { href: '/admin/saleskredit', label: 'Saleskredit', staff: false },
  { href: '/admin/agenter', label: 'Agenter', staff: false },
  { href: '/admin/partnere', label: 'Partnere', staff: true },
  { href: '/admin/indhold', label: 'Indhold', staff: true },
  { href: '/admin/planer', label: 'Planer', staff: false },
  { href: '/admin/loyalitet', label: 'Loyalitet', staff: false },
  { href: '/admin/integrationer', label: 'Integrationer', staff: false },
  { href: '/admin/indstillinger', label: 'Indstillinger', staff: false },
  { href: '/admin/logs', label: 'Logs', staff: false },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  // Rådgivere ser kun faner de har adgang til. Admin-siderne håndhæver selv requireAdmin().
  const tabs = ALL_TABS.filter((t) => s.role === 'admin' || t.staff).map(({ href, label }) => ({ href, label }));
  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 40 }}>
      <div className="admin-head">
        <h1>Administration</h1>
        <Link href="/app">← Tilbage til min side</Link>
      </div>
      <AdminTabs tabs={tabs} />
      {children}
    </div>
  );
}
