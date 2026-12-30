import { shortDate } from './format';
import type { Study } from './types';

/** What is known about paying. */
export interface Sales {
  /** Something can be bought right now. */
  open: boolean;
  /** When payments first opened. Older projects stay fully open. */
  since: string | null;
  /** Projects this person paid for. */
  paid: string[];
}

/** Plans with the full recommendation in every project. Starter is no longer sold. */
const EVERY_PROJECT = ['team', 'starter'];

/**
 * Whether part of a project's recommendation waits for a payment. Whenever something needed to decide this is
 * missing, the answer is no: nobody should lose work over a connection that dropped.
 */
export function isLocked(study: Pick<Study, 'id' | 'sample' | 'team' | 'createdAt'>, plan: string, sales: Sales): boolean {
  if (!sales.open || !sales.since) return false;
  if (study.sample || study.team?.role === 'member') return false;
  if (EVERY_PROJECT.includes(plan) || sales.paid.includes(study.id)) return false;
  return new Date(study.createdAt).getTime() >= new Date(sales.since).getTime();
}

interface PlanState {
  plan: string;
  status: string;
  trialEndsAt: string | null;
  trialExpired: boolean;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean;
}

/** A plan that renews. Buying one project also makes a customer at Stripe, so that alone says nothing. */
export const subscribed = (a: PlanState | null | undefined): boolean => !!a && (a.status === 'active' || a.status === 'past_due' || (a.status === 'trialing' && !!a.currentPeriodEnd));

const days = (iso: string | null): number => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);

/** News about a plan that ended is old after two weeks. */
const fresh = (iso: string | null): boolean => !!iso && Date.now() - new Date(iso).getTime() < 14 * 86_400_000;

/** One line about the plan, when there is something to know. */
export function planSummary(a: PlanState | null, name: string): { tone: 'info' | 'warn'; text: string } | null {
  if (!a) return null;
  if (a.status === 'past_due') return { tone: 'warn', text: `Your last ${name} payment failed. Update your card to keep your plan.` };
  if (a.trialExpired) return fresh(a.trialEndsAt) ? { tone: 'info', text: `Your ${name} trial has ended, so you’re on Free. Your projects are still here.` } : null;
  if (a.status === 'trialing') {
    const n = days(a.trialEndsAt);
    const then = !subscribed(a) ? '. No card on file.' : a.cancelAtPeriodEnd ? '. You cancelled, so nothing is charged after that.' : ', then your subscription starts.';
    return { tone: 'info', text: `${name} trial: ${n} ${n === 1 ? 'day' : 'days'} left${then}` };
  }
  if (a.status === 'canceled') return fresh(a.currentPeriodEnd) ? { tone: 'info', text: `Your ${name} subscription has ended, so you’re on Free. Your projects are still here.` } : null;
  if (a.status === 'active' && a.cancelAtPeriodEnd && a.currentPeriodEnd) return { tone: 'info', text: `${name} ends on ${shortDate(a.currentPeriodEnd)}. You can take it up again from billing until then.` };
  return null;
}

/** Stripe's message about a payment can be slow. For this long nobody is asked to pay for the same thing again. */
const ON_ITS_WAY = 30 * 60_000;

/** Whether someone came back from paying for this and Stripe has not confirmed it yet. `sent` holds when they came back. */
export const onItsWay = (sent: Record<string, number>, what: string, now = Date.now()): boolean => {
  const at = sent[what];
  return typeof at === 'number' && at <= now && now - at < ON_ITS_WAY;
};

/** The next thing someone can do about the Team plan. */
export type TeamStep = 'signUp' | 'manage' | 'tryIt' | 'buy' | 'onTrial' | 'wait';

export function teamStep(a: PlanState | null, now: { open: boolean; trials: boolean }): TeamStep {
  if (!a) return 'signUp';
  if (subscribed(a)) return 'manage';
  if (now.trials && a.status === 'free' && !a.trialEndsAt) return 'tryIt';
  if (now.open) return 'buy';
  return a.status === 'trialing' && !a.trialExpired ? 'onTrial' : 'wait';
}
