'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface AdminTab { href: string; label: string }

const isActive = (path: string, href: string) => (href === '/admin' ? path === '/admin' : path === href || path.startsWith(href + '/'));

export function AdminTabs({ tabs }: { tabs: AdminTab[] }) {
  const path = usePathname();
  return (
    <nav className="admin-tabs" aria-label="Administration">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={isActive(path, t.href) ? 'page' : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}
