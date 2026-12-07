// Fælles danske betegnelser for administrationspanelets kernesider (overblik, medlemmer, økonomi, mægler).
export const MEMBER_STATUS: Record<string, string> = { onboarding: 'Onboarding', active: 'Aktiv', paused: 'Pauset', canceled: 'Opsagt' };
export const SUB_STATUS: Record<string, string> = {
  incomplete: 'Ufuldstændig', trialing: 'Prøveperiode', active: 'Aktiv', past_due: 'Forfalden', canceled: 'Opsagt', unpaid: 'Ubetalt',
};
export const PAY_STATUS: Record<string, string> = { succeeded: 'Gennemført', failed: 'Mislykket', refunded: 'Refunderet', pending: 'Afventer' };
export const REFERRAL_STATUS: Record<string, string> = {
  requested: 'Anmodet', sent: 'Sendt', in_contact: 'I kontakt', offer_received: 'Tilbud modtaget', completed: 'Gennemført', declined: 'Afvist', canceled: 'Annulleret',
};
export const AGREEMENT_MODEL: Record<string, string> = {
  annual_fee: 'Årligt gebyr', per_qualified_referral: 'Pr. kvalificeret henvisning', per_completed_customer: 'Pr. gennemført kunde', custom: 'Tilpasset',
};
export const SALE_STATUS: Record<string, string> = {
  requested: 'Anmodet', valuation: 'Vurdering', preparation: 'Forberedelse', listed: 'Udbudt', offers: 'Bud', sold: 'Solgt', handover: 'Overtagelse', completed: 'Gennemført', canceled: 'Annulleret',
};
export const SALE_ACTIVITY_KIND: Record<string, string> = {
  viewing: 'Fremvisning', buyer_interest: 'Købers interesse', offer: 'Bud', negotiation: 'Forhandling', document: 'Dokument', milestone: 'Milepæl', note: 'Note',
};
export const SAVING_CATEGORY: Record<string, string> = { bank: 'Bank', realkredit: 'Realkredit', forsikring: 'Forsikring', energi: 'Energi', andet: 'Andet' };
export const REC_STATUS: Record<string, string> = { new: 'Ny', seen: 'Set', dismissed: 'Afvist', done: 'Udført' };

const GOOD = new Set(['active', 'succeeded', 'completed', 'trialing', 'done', 'listed']);
const BAD = new Set(['canceled', 'failed', 'unpaid', 'declined', 'dismissed', 'refunded']);
export function tagClass(status: string): string {
  return GOOD.has(status) ? 'active' : BAD.has(status) ? 'off' : 'pending';
}

export function tenure(from: string | null, to?: string | null): string {
  if (!from) return '–';
  const days = Math.floor(((to ? new Date(to).getTime() : Date.now()) - new Date(from).getTime()) / 86400000);
  if (days < 0) return '–';
  if (days < 60) return `${days} dage`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months} mdr.`;
  const y = Math.floor(months / 12), m = months % 12;
  return `${y} år${m ? ` ${m} mdr.` : ''}`;
}
