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
