'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const NAV: [string, string][] = [
  ['/app', 'Overblik'], ['/app/bolig', 'Min bolig'], ['/app/boligformue', 'Min boligformue'], ['/app/formue', 'Samlet formue'], ['/app/ai', 'AXIOM AI'],
  ['/app/boligmarkedet', 'Boligmarkedet'], ['/app/finansiering', 'Finansiering'], ['/app/forsikring', 'Forsikring'],
  ['/app/living', 'AXIOM Living'], ['/app/medlemsfordele', 'Medlemsfordele'], ['/app/saelg', 'Sælg min bolig'], ['/app/medlemsboliger', 'Medlemsboliger'],
  ['/app/dokumenter', 'Dokumenter'], ['/app/indstillinger', 'Indstillinger'],
];
const BOTTOM: [string, string][] = [['/app', 'Overblik'], ['/app/bolig', 'Bolig'], ['/app/ai', 'AI'], ['/app/dokumenter', 'Dokumenter'], ['/app/indstillinger', 'Mere']];

const active = (path: string, href: string) => (href === '/app' ? path === '/app' : path === href || path.startsWith(href + '/'));

export function SideNav() {
  const path = usePathname();
  return <nav aria-label="Medlemsmenu">{NAV.map(([h, l]) => <Link key={h} href={h} aria-current={active(path, h) ? 'page' : undefined}>{l}</Link>)}</nav>;
}

export function BottomNav() {
  const path = usePathname();
  return <nav className="bottom-nav" aria-label="Hurtig navigation">{BOTTOM.map(([h, l]) => <Link key={h} href={h} aria-current={active(path, h) ? 'page' : undefined}>{l}</Link>)}</nav>;
}

export function AiButton() {
  const path = usePathname();
  if (path.startsWith('/app/ai')) return null;
  return <Link className="fab" href="/app/ai">Spørg AXIOM AI</Link>;
}
