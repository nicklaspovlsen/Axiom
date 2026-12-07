import { getSetting } from '@/lib/settings';

export interface CreditModel { enabled: boolean; accrual_percent: number | null; waiting_months: number; cap_per_sale: number | null; attribution_months: number | null; text: string }
export const CREDIT_DEFAULT: CreditModel = { enabled: false, accrual_percent: null, waiting_months: 12, cap_per_sale: null, attribution_months: null, text: '' };
export const getCreditModel = async () => ({ ...CREDIT_DEFAULT, ...(await getSetting<Partial<CreditModel>>('credit.model', {})) });

// Måned (første dag) og dato hvor krediten kan bruges.
export const eligibleFrom = (joinedAt: string | null, waitingMonths: number) => {
  if (!joinedAt) return null;
  const d = new Date(joinedAt); d.setMonth(d.getMonth() + waitingMonths); return d;
};
