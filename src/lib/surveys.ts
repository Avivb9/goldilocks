/**
 * Live surveys: a launched study is published to the cloud so anyone with the
 * link can answer it, and new answers are pulled back into the owner's study.
 */
import { useEffect } from 'react';
import type { Segment, Study, SurveyQuestions, VWResponse } from '../logic/types';
import { announceProgress } from '../store/progress';
import { useStore } from '../store/useStore';
import { supabase, useCloud } from './cloud';

export interface PublicSurvey {
  product: string;
  currency: Study['currency'];
  billing: Study['billing'];
  questions: SurveyQuestions;
  /** Shown at the top of the survey: the buyer's company or name. */
  brand: string;
  status: 'draft' | 'fielding' | 'completed';
}

export const ACTIVE_STUDY_LIMIT: Record<string, number> = { free: 1, starter: 2, team: 10 };
/** Answers a study can collect on each plan. The database enforces the same numbers. */
export const ANSWER_LIMIT: Record<string, number> = { free: 50, starter: 500, team: 5000 };

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Publishes (or re-publishes) a study's survey. Returns how many answers the plan allows. */
export async function publishStudy(study: Study, status: 'fielding' | 'completed'): Promise<number> {
  const acc = useCloud.getState().account;
  const survey: Omit<PublicSurvey, 'status'> = {
    product: study.product,
    currency: study.currency,
    billing: study.billing,
    questions: study.questions,
    brand: acc?.company || acc?.name || 'Pricing survey',
  };
  try {
    const r = await rpc<{ maxResponses: number }>('saas_gl_publish', { p_slug: study.slug, p_study_id: study.id, p_survey: survey, p_status: status });
    return r.maxResponses;
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/slug taken/.test(msg)) throw new Error('That survey link is already in use. Rename the study and try again.');
    throw new Error('Could not publish the survey. Check your connection and try again.');
  }
}

export async function fetchSurvey(slug: string): Promise<PublicSurvey | null> {
  return rpc<PublicSurvey | null>('saas_gl_survey', { p_slug: slug });
}

export async function submitAnswer(slug: string, answer: { segment: Segment; tooCheap: number; cheap: number; expensive: number; tooExpensive: number }): Promise<boolean> {
  return rpc<boolean>('saas_gl_respond', { p_slug: slug, p_answer: answer });
}

type Row = { rid: number; submittedAt: string; segment: Segment; tooCheap: number; cheap: number; expensive: number; tooExpensive: number };
const ridOf = (r: VWResponse) => {
  const m = /-r(\d+)$/.exec(r.id);
  return m ? Number(m[1]) : 0;
};

async function pull(study: Study) {
  const after = study.responses.reduce((m, r) => Math.max(m, ridOf(r)), 0);
  const rows = await rpc<Row[]>('saas_gl_responses', { p_slug: study.slug, p_after: after });
  if (!rows.length && study.responses.length < study.targetResponses) return;
  const st = useStore.getState();
  const fresh: VWResponse[] = rows.map((r) => ({
    id: `${study.id}-r${r.rid}`,
    segment: r.segment,
    tooCheap: Number(r.tooCheap),
    cheap: Number(r.cheap),
    expensive: Number(r.expensive),
    tooExpensive: Number(r.tooExpensive),
    submittedAt: r.submittedAt,
    source: 'link',
  }));
  if (fresh.length) st.addResponses(study.id, fresh);
  const total = study.responses.length + fresh.length;
  if (total >= study.targetResponses) {
    // The public link closes first. If that fails, the study stays open here too and the next check tries again.
    await publishStudy(study, 'completed');
    st.completeStudy(study.id);
    announceProgress(study, Math.min(study.responses.length, study.targetResponses - 1), total);
    st.toast(`${study.name} reached ${study.targetResponses} answers`, 'success', { label: 'See the result', href: `/studies/${study.id}/analysis` });
  } else {
    announceProgress(study, study.responses.length, total);
    st.toast(`${fresh.length} new ${fresh.length === 1 ? 'answer' : 'answers'} on ${study.name}`, 'info', { label: 'Open', href: `/studies/${study.id}/fielding` });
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
