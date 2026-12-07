'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { activeGroup, isActive, type NavGroup } from '@/lib/nav';

// show: 'top' = gruppefaner, 'sub' = faner inde i den aktive gruppe, 'both' = begge (admin)
export default function GroupTabs({ groups, show = 'both' }: { groups: NavGroup[]; show?: 'top' | 'sub' | 'both' }) {
  const path = usePathname();
  const g = activeGroup(groups, path);
  return (
    <>
      {show !== 'sub' && (
        <nav className="admin-tabs" aria-label="Hovedmenu">
          {groups.map((x) => <Link key={x.label} href={x.items[0].href} aria-current={x === g ? 'page' : undefined}>{x.label}</Link>)}
        </nav>
      )}
      {show !== 'top' && g && g.items.length > 1 && (
        <nav className="sub-tabs" aria-label={g.label}>
          {g.items.map((i) => <Link key={i.href} href={i.href} aria-current={isActive(path, i.href) ? 'page' : undefined}>{i.label}</Link>)}
        </nav>
      )}
    </>
  );
}
