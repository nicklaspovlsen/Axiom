export interface NavItem { href: string; label: string; staff?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

export const MEMBER_GROUPS: NavGroup[] = [
  { label: 'Overblik', items: [{ href: '/app', label: 'Overblik' }, { href: '/app/ai', label: 'AXIOM AI' }] },
  { label: 'Min bolig', items: [
    { href: '/app/bolig', label: 'Bolig' }, { href: '/app/finansiering', label: 'Lån' }, { href: '/app/forsikring', label: 'Forsikring' },
    { href: '/app/boligformue', label: 'Værdi og friværdi' }, { href: '/app/dokumenter', label: 'Dokumenter' },
  ] },
  { label: 'Samlet formue', items: [{ href: '/app/formue', label: 'Samlet formue' }] },
  { label: 'Marked og salg', items: [{ href: '/app/boligmarkedet', label: 'Boligmarkedet' }, { href: '/app/saelg', label: 'Sælg min bolig' }, { href: '/app/medlemsboliger', label: 'Medlemsboliger' }] },
  { label: 'Fordele', items: [{ href: '/app/medlemsfordele', label: 'Medlemsfordele' }, { href: '/app/living', label: 'AXIOM Living' }] },
  { label: 'Mere', items: [{ href: '/app/indstillinger', label: 'Indstillinger' }, { href: '/app/notifikationer', label: 'Notifikationer' }] },
];

// staff: true = synlig for rådgivere. Uden flag er siden kun for administratorer.
export const ADMIN_GROUPS: NavGroup[] = [
  { label: 'Overblik', items: [{ href: '/admin', label: 'Overblik' }] },
  { label: 'Medlemmer', items: [{ href: '/admin/medlemmer', label: 'Medlemmer', staff: true }] },
  { label: 'Salg og marked', items: [
    { href: '/admin/maegler', label: 'Mægler', staff: true }, { href: '/admin/medlemsboliger', label: 'Medlemsboliger', staff: true },
    { href: '/admin/datapakker', label: 'Datapakker', staff: true }, { href: '/admin/saleskredit', label: 'Saleskredit' },
    { href: '/admin/agenter', label: 'Agenter' }, { href: '/admin/indhold', label: 'Indhold', staff: true },
  ] },
  { label: 'Forretning', items: [{ href: '/admin/partnere', label: 'Partnere', staff: true }, { href: '/admin/okonomi', label: 'Økonomi' }, { href: '/admin/planer', label: 'Planer' }, { href: '/admin/loyalitet', label: 'Loyalitet' }] },
  { label: 'System', items: [{ href: '/admin/integrationer', label: 'Integrationer' }, { href: '/admin/indstillinger', label: 'Indstillinger' }, { href: '/admin/logs', label: 'Logs' }] },
];

export const isActive = (path: string, href: string) => (href === '/app' || href === '/admin' ? path === href : path === href || path.startsWith(href + '/'));
export const activeGroup = (groups: NavGroup[], path: string) => groups.find((g) => g.items.some((i) => isActive(path, i.href)));
