'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MEMBER_GROUPS, activeGroup } from '@/lib/nav';

export function SideNav() {
  const path = usePathname();
  const g = activeGroup(MEMBER_GROUPS, path);
  return <nav aria-label="Medlemsmenu">{MEMBER_GROUPS.map((x) => <Link key={x.label} href={x.items[0].href} aria-current={x === g ? 'page' : undefined}>{x.label}</Link>)}</nav>;
}

export function BottomNav() {
  const path = usePathname();
  const g = activeGroup(MEMBER_GROUPS, path);
  return <nav className="bottom-nav" aria-label="Hurtig navigation">{MEMBER_GROUPS.map((x) => <Link key={x.label} href={x.items[0].href} aria-current={x === g ? 'page' : undefined}>{x.label}</Link>)}</nav>;
}

export function AiButton() {
  const path = usePathname();
  if (path.startsWith('/app/ai')) return null;
  return <Link className="fab" href="/app/ai">Spørg AXIOM AI</Link>;
}
