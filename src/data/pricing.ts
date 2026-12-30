import type { SwitchedOn } from '../lib/switchedOn';
import prices from './prices.json';

/**
 * What Goldilocks costs, as shown on /, /pricing, /start, in the recommendation and in Settings → Billing.
 * The amounts live in prices.json, because the script that sets up Stripe reads the same file.
 */

/** Length of the free Team trial, in days. No card is collected for it. */
export const TRIAL_DAYS = 14;

/** How many people the owner can invite to one project. The database holds the same limit. */
export const TEAM_PEOPLE = 25;

/** One payment for one project. */
export const PROJECT_PRICE = prices.project;
/** How many answers a project can collect once it is paid for. The database holds the same limit. */
export const PROJECT_ANSWERS = 500;

/** The Team plan, in dollars: paid each month, or once a year. */
export const TEAM_PRICE = prices.team;
export const YEARLY_SAVING = Math.round((1 - prices.team.yearly / (prices.team.monthly * 12)) * 100);

export type Billing = 'monthly' | 'annual';

/** "$79 a month" or "$756 a year". */
export const teamPrice = (billing: Billing): string => (billing === 'annual' ? `$${TEAM_PRICE.yearly} a year` : `$${TEAM_PRICE.monthly} a month`);

export interface Plan {
  id: 'free' | 'project' | 'team';
  name: string;
  price: number;
  /** What the price is for, right after it. */
  unit: string;
  /** A second line under the price. */
  also?: string;
  blurb: string;
  features: string[];
  /** One line for narrow lists. */
  short: string;
}

/** The three ways to use Goldilocks, with what works right now. */
export const plansNow = (on: SwitchedOn): Plan[] => [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    unit: 'for as long as you like',
    blurb: 'See what your buyers accept.',
    features: ['One live survey, up to 50 answers', 'Or a file with answers you already have', 'The accepted range, also by company size', 'Packages, to compare plans before you change them', 'The recommended price and the reasons for it'],
    short: 'One live survey, up to 50 answers.',
  },
  {
    id: 'project',
    name: 'One project',
    price: PROJECT_PRICE,
    unit: 'once',
    blurb: 'For one pricing decision, from the survey to a page people can decide on.',
    features: [
      `Up to ${PROJECT_ANSWERS} answers`,
      'What could go wrong, with numbers',
      'A price test, with how many buyers it needs',
      ...(on.sharing ? ['A link people can read and comment on'] : []),
      'Print it, copy it or edit the text',
      'Runs next to your free survey',
    ],
    short: `The full recommendation, up to ${PROJECT_ANSWERS} answers.`,
  },
  {
    id: 'team',
    name: 'Team',
    price: TEAM_PRICE.monthly,
    unit: 'a month',
    also: `Or $${TEAM_PRICE.yearly} a year, ${YEARLY_SAVING}% less`,
    blurb: on.teams ? 'For teams that price often and decide together.' : 'For teams that price often.',
    features: ['The full recommendation in every project', '10 live surveys at once', 'Up to 5,000 answers in each project', ...(on.teams ? [`Up to ${TEAM_PEOPLE} people in each project, at no extra cost`] : [])],
    short: 'Every project, 10 live surveys, up to 5,000 answers each.',
  },
];

/** The name of the plan on an account. Starter is no longer sold, but some accounts may still have it. */
export const planName = (id: string | null | undefined): string => (id === 'team' ? 'Team' : id === 'starter' ? 'Starter' : 'Free');

/** Whether other people can join in, as far as that works right now. */
export const togetherAnswer = (on: SwitchedOn): string =>
  on.teams
    ? `Yes, on the Team plan. You invite people by email address and work on the same project. They need a free account, not a plan. People who only read and comment need no account at all: they open a link to the recommendation.${on.payments ? ' That link comes with Team and with every project you pay for.' : ''}`
    : on.sharing
      ? 'They can read and comment. Send a link to the recommendation, and nobody needs an account to open it. Working in the same project is not possible yet.'
      : 'Not yet. Each account is for one person. You can copy, print or save a recommendation and send it to anyone.';

/** While nothing can be bought, nothing is held back either. */
export const NOT_OPEN = 'Payments are not open yet. Until they are, every project gets the full recommendation at no cost, and projects you start before then stay that way.';

/** When someone pays, and for what. */
export const payAnswer = (on: SwitchedOn): string =>
  on.notYet
    ? NOT_OPEN
    : `When the recommendation is ready and you want all of it. The survey, the range, the price and the reasons are free. One payment of $${PROJECT_PRICE} opens the rest for that project: what could go wrong, how to test the price, and a page to hand over. It does not renew.`;

export const billingQuestions = (on: SwitchedOn): [string, string][] => [
  ['When do I pay?', payAnswer(on)],
  [
    'How does the Team trial work?',
    `You get ${TRIAL_DAYS} days with everything in the plan, and no card is needed. When it ends you choose Team or carry on with Free. Your projects stay, with what Free includes.`,
  ],
  ['Which one costs less?', `If you price one thing, pay for one project. If you price two or more in the same month, Team costs less than paying for each.`],
  ['Can I cancel Team at any time?', 'Yes. A monthly plan stops at the end of the month, a yearly one at the end of the year you paid for. After that your projects stay, with what Free includes. A project you paid for by itself keeps the full recommendation.'],
  ['What counts as a live survey?', `A survey whose link is open and taking answers. Drafts, closed surveys, imported files and the example don’t count.${on.payments ? ' Neither does a project you paid for.' : ''}`],
  ['Do the people who answer cost anything?', 'No, and they never need an account. Your plan sets how many answers each project can collect.'],
  ['Can several people work on one project?', togetherAnswer(on)],
  ['Can I try it with my own data?', 'Yes. Run one live survey with up to 50 answers, or import a file with answers you already have. Both are free.'],
];
