export type Segment = 'smb' | 'mid' | 'ent';
export const SEGMENTS: Segment[] = ['smb', 'mid', 'ent'];
export const SEGMENT_LABEL: Record<Segment, string> = {
  smb: 'SMB',
  mid: 'Mid-market',
  ent: 'Enterprise',
};
/** How the survey asks for it, so nobody has to know what "mid-market" means. */
export const SEGMENT_SIZE: Record<Segment, string> = {
  smb: '1–49 employees',
  mid: '50–999 employees',
  ent: '1,000+ employees',
};

export type SegmentMix = Record<Segment, number>;

export interface VWResponse {
  id: string;
  segment: Segment;
  tooCheap: number;
  cheap: number;
  expensive: number;
  tooExpensive: number;
  submittedAt: string;
  source: 'link' | 'import' | 'panel';
  /** Features this buyer can't do without. Missing when they were not asked, empty when they picked none. */
  must?: string[];
  /** Features this buyer would pay more for. Missing when they were not asked. */
  extra?: string[];
}

export type StudyStatus = 'draft' | 'fielding' | 'completed';
export type Currency = 'USD' | 'EUR' | 'GBP';
export type BillingPeriod = 'monthly' | 'annual';

export interface SurveyQuestions {
  tooCheap: string;
  cheap: string;
  expensive: string;
  tooExpensive: string;
}

/** What a person can set on a recommendation. Saved with the project. */
export interface RecommendationInputs {
  /** A price they chose instead of the calculated one. */
  price?: number;
  /** What they charge today. Empty for something new. */
  currentPrice?: number;
  /** People who reach the point of buying in a month. */
  buyers?: number;
  /** Share of them who become customers today, 0 to 1. */
  buyRate?: number;
  /** Their own words, shown under the price. */
  note?: string;
}

/** Something a plan can include, in the words of the person who sells it. */
export interface PackFeature {
  id: string;
  name: string;
  /** Share of buyers who won't buy without it, 0 to 1, typed in by hand. Answers are used when there are any. */
  must?: number;
  /** Share of buyers who would pay more for it, 0 to 1, typed in by hand. */
  extra?: number;
  /** Buyers were asked about it, so nobody picking it is an answer too. */
  asked?: boolean;
}

/** A feature the survey, or an imported file, asked about. Shares its id with the feature in the plans. */
export interface AskedFeature {
  id: string;
  name: string;
}

/** A plan at a price, in the project's currency and period. */
export interface Plan {
  id: string;
  name: string;
  price: number;
  /** null means no limit. */
  seatLimit: number | null;
  /** Ids from the project's own feature list. */
  features: string[];
  /** Of 100 new customers, how many take it. Only on plans sold today. Scaled if they don't add up to 100. */
  share?: number;
}

/** What the answers can't tell. Anything left out uses a starting value that is labelled as assumed. */
export interface PackMarket {
  /** Company sizes among real buyers. Left out, it is the mix in the answers. */
  mix?: SegmentMix;
  /** People who would use the product at a typical company of each size. */
  seats?: Partial<Record<Segment, number>>;
  /** Prices are for each user instead of the whole company. */
  perSeat?: boolean;
  /** How much more someone pays for a feature they would pay extra for, 0 to 1. */
  worth?: number;
}

/** A saved set of plans to compare with today's. */
export interface PackOption {
  id: string;
  name: string;
  note: string;
  plans: Plan[];
  createdAt: string;
  updatedAt: string;
}

/** The plans, features and options of one project. */
export interface Pack {
  features: PackFeature[];
  /** What is sold now, or would be sold first. */
  today: Plan[];
  /** Nothing is on sale yet, so "today" is a first idea and not a price anyone pays. */
  unsold?: boolean;
  /** The plan the survey asked about. */
  surveyed: string;
  /** What is being tried out. Missing means nothing has changed yet. */
  draft?: Plan[];
  /** The saved option being tried out. */
  opened?: string;
  options: PackOption[];
  /** Options ticked for comparison, three at most. */
  compare: string[];
  market: PackMarket;
  /** The option shown in the recommendation. */
  chosen?: string;
}

/** One pricing project: the survey, its answers and the recommendation made from them. */
export interface Study {
  id: string;
  slug: string;
  name: string;
  product: string;
  description: string;
  currency: Currency;
  billing: BillingPeriod;
  status: StudyStatus;
  owner: string;
  createdAt: string;
  updatedAt: string;
  launchedAt?: string;
  completedAt?: string;
  segmentMix: SegmentMix;
  targetResponses: number;
  questions: SurveyQuestions;
  responses: VWResponse[];
  /** Reference price (median perceived value) per segment. Only used to simulate answers for sample studies. */
  anchors: Record<Segment, number>;
  /** Published to a real survey link; responses come from people. */
  live?: boolean;
  /** Ships with the app. Its answers are simulated and never mix with real ones. */
  sample?: boolean;
  rec?: RecommendationInputs;
  /** One line about the product, shown to buyers above the questions. */
  about?: string;
  /** The name buyers see at the top of the survey. Empty means the company in the account, or the product. */
  brand?: string;
  /** Plans and options. Missing until someone opens Packages and fills in what they sell. */
  pack?: Pack;
  /** Features the survey asks about, or that came with imported answers. */
  asks?: AskedFeature[];
  /** Other people work in this project too. `version` is the shared copy this one is based on. */
  team?: { id: string; role: 'owner' | 'member'; version: number; owner?: string };
}

export type FeatureId =
  | 'integrations'
  | 'guests'
  | 'timeTracking'
  | 'analytics'
  | 'automations'
  | 'api'
  | 'customRoles'
  | 'sso'
  | 'auditLogs'
  | 'prioritySupport';

export interface Tier {
  id: string;
  name: string;
  price: number;
  /** null = unlimited seats */
  seatLimit: number | null;
  features: FeatureId[];
}

export interface Assumptions {
  leads: number;
  trialRate: number; // 0..1
  annualDiscount: number; // 0..0.4
  mix: SegmentMix; // shares, sum to 1
}

export interface Scenario {
  id: string;
  name: string;
  note: string;
  tiers: Tier[];
  assumptions: Assumptions;
  createdAt: string;
  updatedAt: string;
  isBaseline?: boolean;
}

export interface Memo {
  id: string;
  title: string;
  scenarioId: string;
  studyId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: string;
  status: 'draft' | 'shared';
}
