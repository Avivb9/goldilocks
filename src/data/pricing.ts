/**
 * Plans shown on /, /pricing, /start and in Settings → Billing.
 * Proposed launch prices. Change them here and every page follows.
 * Set SHOW_PLACEHOLDER_NOTICE to true to label prices as provisional.
 */
export const SHOW_PLACEHOLDER_NOTICE = false;

/** Length of the free trial on paid plans, in days. No card is collected for a trial. */
export const TRIAL_DAYS = 14;

/** Months charged when billed yearly: 20% off, so 12 months cost 9.6. */
export const ANNUAL_MONTHS_PAID = 9.6;

export interface Plan {
  id: 'free' | 'starter' | 'team' | 'business';
  name: string;
  /** Monthly price in USD, billed monthly. null = custom / contact. */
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
    blurb: 'Learn the method on the sample study, then run one small study of your own.',
    features: ['Sample workspace with a finished study', '1 live study', 'Up to 50 answers per study', 'CSV import and export', 'Packaging lab, scenarios and memos'],
    cta: 'Start free',
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 10,
    unit: 'per month',
    blurb: 'For one product marketer pricing one product.',
    features: ['2 live studies', 'Up to 500 answers per study', 'CSV import and export', 'Packaging lab, scenarios and memos'],
    cta: 'Start 14-day trial',
    trial: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 40,
    unit: 'per month',
    blurb: 'For pricing several plans or products at once.',
    features: ['10 live studies', 'Up to 5,000 answers per study', 'CSV import and export', 'Packaging lab, scenarios and memos'],
    cta: 'Start 14-day trial',
    featured: true,
    trial: true,
  },
  {
    id: 'business',
    name: 'Business',
    price: null,
    unit: 'price on request',
    blurb: 'For needs that go past the Team plan. Say what you are pricing and we will work out a price.',
    features: ['More than 10 live studies', 'More than 5,000 answers per study', 'Everything in Team'],
    cta: 'Contact us',
  },
];

export type Billing = 'monthly' | 'annual';

/** Monthly price for the chosen billing period, rounded to whole dollars. */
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
    `Starter and Team come with a ${TRIAL_DAYS}-day trial with the full limits of the plan. No card is needed to start. When the trial ends you choose a plan or drop to Free, and your studies stay put.`,
  ],
  ['Can I cancel anytime?', 'Yes. Monthly plans stop at the end of the month you cancel in. Annual plans run to the end of the year you paid for.'],
  ['What counts as a live study?', 'A study whose survey link is open and taking answers. Drafts, closed studies and the sample studies don’t count.'],
  ['Do the people who answer cost anything?', 'No. They never need an account. Your plan sets how many answers each study can collect.'],
  ['Is there a discount for paying yearly?', 'Yes. Paying yearly saves 20% on Starter and Team.'],
  ['Can several people share a plan?', 'Not yet. Each account is for one person. You can copy, print or save a memo and send it to anyone.'],
  ['Can I try it with my own data?', 'Yes. Free runs one live study of up to 50 answers. You can also import a CSV of answers you already have.'],
];
