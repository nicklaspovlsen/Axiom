import { kr, dkDate } from '@/lib/format';

export interface DerivedRec { key: string; title: string; body: string; href: string }

interface Input {
  property: { id: string } | null;
  valuations: number;
  loans: { monthly_payment: number | null; lender: string | null }[];
  policies: { insurer: string | null; renewal_date: string | null }[];
  goals: string[];
}

// Anbefalinger udledes udelukkende af det, medlemmet selv har registreret. Ingen markedsdata antages.
export function derivedRecommendations(d: Input): DerivedRec[] {
  const out: DerivedRec[] = [];
  if (!d.property) { out.push({ key: 'add_property', title: 'Tilføj din bolig', body: 'Uden boligoplysninger kan AXIOM ikke vise værdi, friværdi eller anbefalinger.', href: '/app/bolig' }); return out; }
  if (d.valuations === 0) out.push({ key: 'add_valuation', title: 'Du har ingen vurdering af din bolig endnu', body: 'Tilføj en vurdering, eller bestil en personlig vurdering, så boligformue og friværdi kan beregnes.', href: '/app/bolig' });
  if (d.loans.length === 0) out.push({ key: 'add_loans', title: 'Registrér dine lån', body: 'Når dine lån er registreret, kan du se friværdi, belåningsgrad og scenarier for renteændringer.', href: '/app/finansiering' });
  else {
    const total = d.loans.reduce((s, l) => s + (l.monthly_payment ?? 0), 0);
    out.push({ key: 'review_financing', title: 'Gennemgå din finansiering', body: total > 0 ? `Din registrerede samlede ydelse er ${kr(total)} om måneden. Se hvad en renteændring betyder, eller bed om en gennemgang.` : 'Se hvad en renteændring betyder, eller bed om en gennemgang af din finansiering.', href: '/app/finansiering' });
  }
  if (d.policies.length === 0) out.push({ key: 'add_insurance', title: 'Registrér dine forsikringer', body: 'Så kan du få overblik over dækning, selvrisiko og mulige overlap.', href: '/app/forsikring' });
  const soon = d.policies.filter((p) => p.renewal_date && new Date(p.renewal_date).getTime() - Date.now() < 60 * 86400000 && new Date(p.renewal_date).getTime() > Date.now() - 86400000);
  soon.forEach((p) => out.push({ key: `renew_${p.insurer}`, title: 'Din forsikringsaftale bør gennemgås', body: `${p.insurer ?? 'Din police'} fornyes ${dkDate(p.renewal_date)}. Overvej at gennemgå dækning og pris, før den fornyes.`, href: '/app/forsikring' }));
  if (d.goals.includes('renovate') || d.goals.includes('increase_value')) out.push({ key: 'living', title: 'Se inspiration til forbedringer', body: 'Du har angivet, at du vil renovere eller øge boligens værdi. Se artikler og opret et projekt.', href: '/app/living' });
  return out;
}
