import { generatePanel } from '../logic/panel';
import { plansFromScenario } from '../logic/pack';
import { recommend, recommendationToMarkdown } from '../logic/recommendation';
import { hashString } from '../logic/rng';
import type { Assumptions, BillingPeriod, Memo, Pack, PackOption, Scenario, Study, SurveyQuestions, Tier, VWResponse } from '../logic/types';
import { FEATURES } from './features';

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** The made-up company behind the sample data. */
export const SAMPLE_COMPANY = 'Tidepool';

export const SAMPLE_OWNER = 'Sample';

/** Scenarios and the memo that every new workspace starts with. */
export const DEFAULT_SCENARIO_IDS = ['scn-baseline', 'scn-pro99', 'scn-starter39'];
export const SAMPLE_MEMO_ID = 'memo-pro99';

export function defaultQuestions(billing: BillingPeriod = 'monthly'): SurveyQuestions {
  return {
    tooCheap: `At what ${billing} price would {product} be so cheap that you would question its quality?`,
    cheap: `At what ${billing} price would {product} be a bargain, a great buy for the money?`,
    expensive: `At what ${billing} price would {product} start to feel expensive, though you would still consider it?`,
    tooExpensive: `At what ${billing} price would {product} be so expensive that you would not consider buying it?`,
  };
}

export const DEFAULT_TIERS: Tier[] = [
  { id: 'starter', name: 'Starter', price: 29, seatLimit: 10, features: ['integrations', 'guests'] },
  {
    id: 'pro',
    name: 'Pro',
    price: 79,
    seatLimit: 50,
    features: ['integrations', 'guests', 'timeTracking', 'analytics', 'automations', 'api'],
  },
  {
    id: 'business',
    name: 'Business',
    price: 199,
    seatLimit: null,
    features: [
      'integrations',
      'guests',
      'timeTracking',
      'analytics',
      'automations',
      'api',
      'customRoles',
      'sso',
      'auditLogs',
      'prioritySupport',
    ],
  },
];

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  leads: 1800,
  trialRate: 0.32,
  annualDiscount: 0.15,
  mix: { smb: 0.5, mid: 0.35, ent: 0.15 },
};

/** The project whose plans fill the packaging example. */
export const SAMPLE_PACK_STUDY = 'pro-q3';

/** Adds what each simulated buyer said about features. The same buyer always says the same. */
export function withFeatureAnswers(responses: VWResponse[]): VWResponse[] {
  const chance = (key: string) => hashString(key) / 4294967296;
  return responses.map((r) => ({
    ...r,
    must: FEATURES.filter((f) => chance(`${r.id}|must|${f.id}`) < f.mustHave[r.segment] * 0.5).map((f) => f.id),
    extra: FEATURES.filter((f) => chance(`${r.id}|extra|${f.id}`) < 0.05 + (0.6 * f.niceValue[r.segment]) / 55).map((f) => f.id),
  }));
}

/** The sample company's plans and saved options, and any a person made with them in the older lab. */
export function samplePack(own: Scenario[] = [], now = Date.now()): Pack {
  const [base, ...rest] = seedScenarios(now);
  const option = (s: Scenario): PackOption => ({ id: s.id, name: s.name, note: s.note, plans: plansFromScenario(s), createdAt: s.createdAt, updatedAt: s.updatedAt });
  const share: Record<string, number> = { starter: 52, pro: 36, business: 12 };
  return {
    features: FEATURES.map((f) => ({ id: f.id, name: f.name })),
    today: plansFromScenario(base).map((p) => ({ ...p, share: share[p.id] })),
    surveyed: 'pro',
    draft: plansFromScenario(base).map((p) => (p.id === 'pro' ? { ...p, price: 89 } : p)),
    options: [...rest, ...own].map(option),
    compare: rest.map((s) => s.id),
    market: {},
  };
}

export function seedStudies(now = Date.now()): Study[] {
  const pro: Study = {
    id: 'pro-q3',
    slug: 'tidepool-pro-q3',
    name: 'Pro plan pricing, Q3',
    product: 'Tidepool Pro',
    description: 'Accepted monthly price range for the Pro plan ahead of the Q4 packaging refresh.',
    currency: 'USD',
    billing: 'monthly',
    status: 'completed',
    owner: SAMPLE_OWNER,
    sample: true,
    createdAt: new Date(now - 26 * DAY).toISOString(),
    launchedAt: new Date(now - 21 * DAY).toISOString(),
    completedAt: new Date(now - 9 * DAY).toISOString(),
    updatedAt: new Date(now - 2 * DAY).toISOString(),
    segmentMix: { smb: 0.45, mid: 0.35, ent: 0.2 },
    targetResponses: 200,
    questions: defaultQuestions(),
    anchors: { smb: 58, mid: 82, ent: 115 },
    responses: [],
    rec: { currentPrice: 79 },
  };
  pro.responses = withFeatureAnswers(generatePanel('pro', 212, pro.segmentMix, pro.anchors, now - 9 * DAY, 12 * 24));
  pro.pack = samplePack([], now);

  const ent: Study = {
    id: 'ent-addons',
    slug: 'tidepool-ent-addons',
    name: 'Enterprise add-ons',
    product: 'the Tidepool Security & Compliance add-on',
    description: 'Willingness to pay for SSO, audit logs and data residency sold as an add-on.',
    currency: 'USD',
    billing: 'monthly',
    status: 'fielding',
    owner: SAMPLE_OWNER,
    sample: true,
    createdAt: new Date(now - 6 * DAY).toISOString(),
    launchedAt: new Date(now - 3 * DAY).toISOString(),
    updatedAt: new Date(now - 2 * HOUR).toISOString(),
    segmentMix: { smb: 0.1, mid: 0.4, ent: 0.5 },
    targetResponses: 250,
    questions: defaultQuestions(),
    anchors: { smb: 30, mid: 48, ent: 75 },
    responses: [],
  };
  ent.responses = generatePanel('ent', 108, ent.segmentMix, ent.anchors, now - 20 * 60_000, 3 * 24);

  const starter: Study = {
    id: 'starter-tier',
    slug: 'tidepool-starter',
    name: 'Starter tier',
    product: 'Tidepool Starter',
    description: 'Entry price for small teams moving off spreadsheets.',
    currency: 'USD',
    billing: 'monthly',
    status: 'draft',
    owner: SAMPLE_OWNER,
    sample: true,
    createdAt: new Date(now - 1 * DAY).toISOString(),
    updatedAt: new Date(now - 5 * HOUR).toISOString(),
    segmentMix: { smb: 0.7, mid: 0.25, ent: 0.05 },
    targetResponses: 150,
    questions: defaultQuestions(),
    anchors: { smb: 14, mid: 20, ent: 30 },
    responses: [],
  };
  return [pro, ent, starter];
}

export function seedScenarios(now = Date.now()): Scenario[] {
  const clone = (t: Tier[]) => t.map((x) => ({ ...x, features: [...x.features] }));
  const baseline: Scenario = {
    id: 'scn-baseline',
    name: 'Current pricing',
    note: 'The sample company’s prices today.',
    tiers: clone(DEFAULT_TIERS),
    assumptions: { ...DEFAULT_ASSUMPTIONS, mix: { ...DEFAULT_ASSUMPTIONS.mix } },
    createdAt: new Date(now - 20 * DAY).toISOString(),
    updatedAt: new Date(now - 20 * DAY).toISOString(),
    isBaseline: true,
  };
  const proUp = clone(DEFAULT_TIERS);
  proUp[1].price = 99;
  proUp[1].features.push('sso');
  proUp[2].price = 249;
  const s2: Scenario = {
    id: 'scn-pro99',
    name: 'Pro at $99 with SSO',
    note: 'Put SSO in Pro for mid-market buyers, and raise Pro and Business.',
    tiers: proUp,
    assumptions: { ...DEFAULT_ASSUMPTIONS, mix: { ...DEFAULT_ASSUMPTIONS.mix } },
    createdAt: new Date(now - 4 * DAY).toISOString(),
    updatedAt: new Date(now - 2 * DAY).toISOString(),
  };
  const lean = clone(DEFAULT_TIERS);
  lean[0].price = 39;
  lean[0].seatLimit = 5;
  const s3: Scenario = {
    id: 'scn-starter39',
    name: 'Starter at $39, 5 users',
    note: 'A higher price and a lower user limit, so growing teams move to Pro.',
    tiers: lean,
    assumptions: { ...DEFAULT_ASSUMPTIONS, mix: { ...DEFAULT_ASSUMPTIONS.mix } },
    createdAt: new Date(now - 3 * DAY).toISOString(),
    updatedAt: new Date(now - 3 * DAY).toISOString(),
  };
  return [baseline, s2, s3];
}

export function seedMemos(studies: Study[], now = Date.now()): Memo[] {
  const study = studies[0];
  const date = new Date(now - 2 * DAY);
  const r = recommend(study)!;
  return [
    {
      id: SAMPLE_MEMO_ID,
      title: r.title,
      scenarioId: '',
      studyId: study.id,
      content: recommendationToMarkdown(r, undefined, date),
      createdAt: date.toISOString(),
      updatedAt: date.toISOString(),
      author: SAMPLE_OWNER,
      status: 'draft',
    },
  ];
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
  kind: 'study' | 'memo';
}


