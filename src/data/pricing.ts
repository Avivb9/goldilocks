import type { SwitchedOn } from '../lib/abilities';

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

/** How many people the owner can invite to one project. The database holds the same limit. */
export const TEAM_PEOPLE = 25;

const EVERY_STAGE = 'Range, packages and recommendation';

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
    blurb: 'See the finished example, then run one small survey of your own.',
    features: ['1 live survey', 'Up to 50 answers per project', 'CSV import and export', EVERY_STAGE],
    cta: 'Start free',
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 10,
    unit: 'per month',
    blurb: 'For one product marketer pricing one product.',
    features: ['2 live surveys', 'Up to 500 answers per project', 'CSV import and export', EVERY_STAGE],
    cta: 'Start 14-day trial',
    trial: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 40,
    unit: 'per month',
    blurb: 'For pricing several plans or products at once.',
    features: ['10 live surveys', 'Up to 5,000 answers per project', 'CSV import and export', EVERY_STAGE],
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
    features: ['More than 10 live surveys', 'More than 5,000 answers per project', 'Everything in Team'],
    cta: 'Contact us',
  },
];

/** The plans with what works right now. */
export const plansNow = (on: SwitchedOn): Plan[] =>
  PLANS.map((p) => ({
    ...p,
    features: [
      ...p.features.map((f) => (on.sharing && f === EVERY_STAGE ? 'Range, packages and a recommendation you can share' : f)),
      ...(on.teams && p.id === 'team' ? [`Up to ${TEAM_PEOPLE} people in each project, at no extra cost`] : []),
    ],
  }));

/** Whether other people can join in, as far as that works right now. */
export const togetherAnswer = (on: SwitchedOn): string =>
  on.teams
    ? 'Yes, on the Team plan. You invite people by email address and work on the same project. They need a free account, not a plan. People who only read and comment need no account at all: send them a link to the recommendation.'
    : on.sharing
      ? 'They can read and comment. Send a link to the recommendation, and nobody needs an account to open it. Working in the same project is not possible yet.'
      : 'Not yet. Each account is for one person. You can copy, print or save a recommendation and send it to anyone.';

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

export const billingQuestions = (on: SwitchedOn): [string, string][] => [
  [
    'How does the free trial work?',
    `Starter and Team come with a ${TRIAL_DAYS}-day trial with the full limits of the plan. No card is needed to start. When the trial ends you choose a plan or drop to Free, and your projects stay put.`,
  ],
  ['Can I cancel anytime?', 'Yes. Monthly plans stop at the end of the month you cancel in. Annual plans run to the end of the year you paid for.'],
  ['What counts as a live survey?', 'A survey whose link is open and taking answers. Drafts, closed surveys, imported files and the example don’t count.'],
  ['Do the people who answer cost anything?', 'No. They never need an account. Your plan sets how many answers each project can collect.'],
  ['Is there a discount for paying yearly?', 'Yes. Paying yearly saves 20% on Starter and Team.'],
  ['Can several people work on one project?', togetherAnswer(on)],
  ['Can I try it with my own data?', 'Yes. Free runs one live survey of up to 50 answers. You can also import a CSV of answers you already have.'],
];
