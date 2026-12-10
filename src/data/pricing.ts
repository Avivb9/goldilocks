/**
 * Plans shown on /, /pricing, /start and in Settings → Billing.
 * Proposed launch prices. Change them here and every page follows.
 * Set SHOW_PLACEHOLDER_NOTICE to true to label prices as provisional.
 */
export const SHOW_PLACEHOLDER_NOTICE = false;

/** Length of the free trial on paid plans, in days. No card is collected for a trial. */
export const TRIAL_DAYS = 14;

/** Months charged when billed yearly (12 months for the price of 10). */
export const ANNUAL_MONTHS_PAID = 10;

export interface Plan {
  id: 'free' | 'starter' | 'team' | 'business';
  name: string;
  /** Monthly price per seat in USD, billed monthly; null = custom / contact. */
  price: number | null;
  unit: string;
  blurb: string;
  features: string[];
  cta: string;
  featured?: boolean;
  trial?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    unit: 'forever',
    blurb: 'Learn the method on the sample catalogue, then run one small study of your own.',
    features: ['Sample workspace with finished study', '1 active study', 'Up to 50 responses', 'Packaging lab (read-only scenarios)'],
    cta: 'Start free',
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 19,
    unit: 'per seat / month',
    blurb: 'For one product marketer pricing one product.',
    features: ['3 seats', '2 active studies', '500 responses a year', 'CSV import and export', 'Recommendation memos'],
    cta: 'Start 14-day trial',
    trial: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 49,
    unit: 'per seat / month',
    blurb: 'For a pricing group running a packaging refresh.',
    features: ['Up to 15 seats', '10 active studies', '5,000 responses a year', 'Packaging lab and scenarios', 'Shareable memos and survey links'],
    cta: 'Start 14-day trial',
    featured: true,
    trial: true,
  },
  {
    id: 'business',
    name: 'Business',
    price: null,
    unit: 'annual contract',
    blurb: 'For companies pricing several products and regions.',
    features: ['Unlimited seats', 'Multiple workspaces', 'SSO and audit logs', 'Panel sourcing help'],
    cta: 'Talk to us',
  },
];

export type Billing = 'monthly' | 'annual';

/** Per-seat monthly price for the chosen billing period, rounded to whole dollars. */
export function seatPrice(p: Plan, billing: Billing): number | null {
  if (p.price === null) return null;
  if (billing === 'monthly' || p.price === 0) return p.price;
  return Math.round((p.price * ANNUAL_MONTHS_PAID) / 12);
}

export function planById(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export const BILLING_FAQ: [string, string][] = [
  [
    'How does the free trial work?',
    `Starter and Team come with a ${TRIAL_DAYS}-day trial with every feature switched on. No card is needed to start. When the trial ends you choose a plan or drop to Free, and your studies stay put.`,
  ],
  ['Can I cancel anytime?', 'Yes. Monthly plans stop at the end of the month you cancel in. Annual plans run to the end of the year you paid for.'],
  ['What counts as a seat?', 'Anyone who can edit studies, scenarios or memos. Viewers who only read a shared memo are free.'],
  ['Do respondents cost anything?', 'No. Responses count toward your plan’s yearly allowance, and survey takers never need an account.'],
  ['Is there a discount for paying yearly?', 'Annual billing charges ten months for twelve on Starter and Team. Business is always an annual contract.'],
  ['Can I try it with my own data?', 'Yes. Free runs one study of up to 50 responses, or import a CSV of answers you already have.'],
];
