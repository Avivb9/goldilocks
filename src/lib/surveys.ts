/**
 * Live surveys: a launched study is published to the cloud so anyone with the
 * link can answer it, and new answers are pulled back into the owner's study.
 */
import { useEffect } from 'react';
import { PROJECT_ANSWERS } from '../data/pricing';
import { SAMPLE_COMPANY } from '../data/seed';
import { projectHref } from '../logic/project';
import type { AskedFeature, Study, SurveyQuestions, VWResponse } from '../logic/types';
import { announceProgress } from '../store/progress';
import { useStore } from '../store/useStore';
import { databaseStep, NEEDS } from './abilities';
import { rpc, useCloud } from './cloud';
import { isPaid, usePayments } from './payments';

export interface PublicSurvey {
  product: string;
  currency: Study['currency'];
  billing: Study['billing'];
  questions: SurveyQuestions;
  /** One line about the product, shown above the questions. */
  about?: string;
  /** Shown at the top of the survey: who is asking. */
  brand: string;
  /** Features to ask about after the prices. */
  features?: AskedFeature[];
  status: 'draft' | 'fielding' | 'completed';
}

export const ACTIVE_STUDY_LIMIT: Record<string, number> = { free: 1, starter: 2, team: 10 };
/** Answers a study can collect on each plan. The database enforces the same numbers. */
export const ANSWER_LIMIT: Record<string, number> = { free: 50, starter: 500, team: 5000 };

/** The plan whose limits count for a project: its owner's. Only the Team plan can invite people. */
const planFor = (study: Pick<Study, 'team'> | undefined, plan: string | undefined): string => (study?.team?.role === 'member' ? 'team' : (plan ?? 'free'));

/** How many answers this project can collect: what the plan allows, or more once the project itself is paid for. */
export function answerLimit(study: Pick<Study, 'id' | 'team'> | undefined, plan: string | undefined): number {
  const cap = ANSWER_LIMIT[planFor(study, plan)] ?? ANSWER_LIMIT.free;
  return isPaid(study?.id) ? Math.max(cap, PROJECT_ANSWERS) : cap;
}

/** The same number on screen. It follows a payment made a moment ago. */
export function useAnswerLimit(study: Pick<Study, 'id' | 'team'> | undefined): number {
  const plan = useCloud((s) => s.account?.effective);
  usePayments((s) => s.paid);
  return answerLimit(study, plan);
}

/** Surveys that take up room in the plan. Someone else's project counts for them, and a paid one stands on its own. */
export const takesRoom = (s: Study, paid: string[]): boolean => !!s.live && s.status === 'fielding' && s.team?.role !== 'member' && !paid.includes(s.id);

/** Why another survey cannot go live on this plan, or null when it can. */
export function liveLimit(plan: string, id: string): string | null {
  const { studies } = useStore.getState();
  if (studies.find((x) => x.id === id)?.team?.role === 'member' || isPaid(id)) return null;
  const { paid, open } = usePayments.getState();
  const cap = ACTIVE_STUDY_LIMIT[plan] ?? 1;
  const active = studies.filter((x) => x.id !== id && takesRoom(x, paid)).length;
  if (active < cap) return null;
  return `Your plan runs ${cap} live ${cap === 1 ? 'survey' : 'surveys'} at a time. ${open ? 'Close one, or pay for this project to run it as well.' : 'Close one first.'}`;
}

const NO_BRAND = 'Pricing survey';
/** Who a survey says it is from. The name on the account is private, so it is never used here. */
export function surveyBrand(study: Pick<Study, 'brand' | 'sample'>): string {
  return study.brand?.trim() || (study.sample ? SAMPLE_COMPANY : useCloud.getState().account?.company?.trim()) || NO_BRAND;
}

/** Publishes (or re-publishes) a study's survey. Returns how many answers the plan allows. */
export async function publishStudy(study: Study, status: 'fielding' | 'completed'): Promise<number> {
  // Never ask people something whose answer would be thrown away.
  const features = study.asks?.length && (await databaseStep()) >= NEEDS.featureQuestions ? study.asks : undefined;
  const survey: Omit<PublicSurvey, 'status'> = {
    product: study.product,
    currency: study.currency,
    billing: study.billing,
    questions: study.questions,
    about: study.about,
    brand: surveyBrand(study),
    ...(features ? { features } : {}),
  };
  try {
    const r = await rpc<{ maxResponses: number }>('saas_gl_publish', { p_slug: study.slug, p_study_id: study.id, p_survey: survey, p_status: status });
    return r.maxResponses;
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/slug taken/.test(msg)) throw new Error('That survey link is already in use. Change the product name a little and try again.');
    throw new Error('Could not publish the survey. Check your connection and try again.');
  }
}

export async function fetchSurvey(slug: string): Promise<PublicSurvey | null> {
  return rpc<PublicSurvey | null>('saas_gl_survey', { p_slug: slug });
}

type Answer = Pick<VWResponse, 'segment' | 'tooCheap' | 'cheap' | 'expensive' | 'tooExpensive' | 'must' | 'extra'>;

export async function submitAnswer(slug: string, answer: Answer): Promise<boolean> {
  return rpc<boolean>('saas_gl_respond', { p_slug: slug, p_answer: answer });
}

type Row = Answer & { rid: number; submittedAt: string };
const ridOf = (r: VWResponse) => {
  const m = /-r(\d+)$/.exec(r.id);
  return m ? Number(m[1]) : 0;
};

/** Answers from the link that this project does not have yet. */
async function newAnswers(study: Study): Promise<VWResponse[]> {
  const after = study.responses.reduce((m, r) => Math.max(m, ridOf(r)), 0);
  const rows = await rpc<Row[]>('saas_gl_responses', { p_slug: study.slug, p_after: after });
  // Two checks can run at once.
  const have = new Set(useStore.getState().studies.find((s) => s.id === study.id)?.responses.map((r) => r.id));
  const fresh = rows.map((r): VWResponse => ({
    id: `${study.id}-r${r.rid}`,
    segment: r.segment,
    tooCheap: Number(r.tooCheap),
    cheap: Number(r.cheap),
    expensive: Number(r.expensive),
    tooExpensive: Number(r.tooExpensive),
    submittedAt: r.submittedAt,
    source: 'link',
    ...(Array.isArray(r.must) || Array.isArray(r.extra) ? { must: r.must ?? [], extra: r.extra ?? [] } : {}),
  }));
  return fresh.filter((r) => !have.has(r.id));
}

/** Reads the answers so far without announcing them, for someone who joins a project later. */
export async function catchUp(study: Study): Promise<void> {
  const fresh = await newAnswers(study);
  if (fresh.length) useStore.getState().addResponses(study.id, fresh);
}

async function pull(study: Study) {
  const fresh = await newAnswers(study);
  if (!fresh.length && study.responses.length < study.targetResponses) return;
  const st = useStore.getState();
  if (fresh.length) st.addResponses(study.id, fresh);
  const total = study.responses.length + fresh.length;
  if (total >= study.targetResponses) {
    // The public link closes first. If that fails, the study stays open here too and the next check tries again.
    await publishStudy(study, 'completed');
    st.completeStudy(study.id);
    announceProgress(study, Math.min(study.responses.length, study.targetResponses - 1), total);
    st.toast(`${study.name} reached ${study.targetResponses} answers`, 'success', { label: 'See the result', href: projectHref(study.id, 'range') });
  } else {
    announceProgress(study, study.responses.length, total);
    st.toast(`${fresh.length} new ${fresh.length === 1 ? 'answer' : 'answers'} on ${study.name}`, 'info', { label: 'Open', href: projectHref(study.id, 'ask') });
  }
}

/** While the app is open, pulls new answers for every live study every 15 seconds. */
export function useLiveResponses() {
  const signedIn = useCloud((s) => !!s.account);
  useEffect(() => {
    if (!signedIn) return;
    let stop = false;
    const tick = async () => {
      const live = useStore.getState().studies.filter((s) => s.live && s.status === 'fielding');
      for (const s of live) {
        try {
          await pull(s);
        } catch (e) {
          console.warn('response sync failed', e);
        }
      }
      if (!stop) timer = window.setTimeout(tick, 15_000);
    };
    let timer = window.setTimeout(tick, 1_000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [signedIn]);
}
