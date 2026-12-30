/**
 * What can be bought, and what this person bought. The last known state is kept in the browser, so a page
 * opens the way it closed and does not change shape when the server answers.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import type { Billing } from '../data/pricing';
import type { Study } from '../logic/types';
import { isLocked, onItsWay, subscribed, teamStep, type Sales, type TeamStep } from '../logic/unlock';
import { databaseStep, NEEDS, useAbility } from './abilities';
import { api, PAYMENTS_KEY, refreshAccount, rpc, useCloud, type Account } from './cloud';

interface Known extends Sales {
  /** The server answered at least once in this browser. Before that, nothing is said about paying. */
  asked: boolean;
  /** Whose purchases these are. */
  user: string | null;
  /** The plan whose limits apply to them. */
  plan: string;
  /** Payments Stripe has not confirmed yet: a project or 'team', and when this person came back from paying. */
  sent: Record<string, number>;
  /** What this person left for Stripe's page to pay for, and has not come back from. */
  leftFor: string | null;
}

const NOTHING: Known = { asked: false, open: false, since: null, paid: [], user: null, plan: 'free', sent: {}, leftFor: null };

function read(): Known {
  try {
    const k = JSON.parse(localStorage.getItem(PAYMENTS_KEY) ?? 'null') as Partial<Known> | null;
    if (!k || typeof k !== 'object') return NOTHING;
    return {
      asked: k.asked === true,
      open: k.open === true,
      since: typeof k.since === 'string' ? k.since : null,
      paid: Array.isArray(k.paid) ? k.paid.filter((x) => typeof x === 'string') : [],
      user: typeof k.user === 'string' ? k.user : null,
      plan: typeof k.plan === 'string' ? k.plan : 'free',
      sent: k.sent && typeof k.sent === 'object' ? k.sent : {},
      leftFor: typeof k.leftFor === 'string' ? k.leftFor : null,
    };
  } catch {
    return NOTHING;
  }
}

export const usePayments = create<Known>(read);
usePayments.subscribe((k) => {
  try {
    localStorage.setItem(PAYMENTS_KEY, JSON.stringify(k));
  } catch {
    /* storage blocked: it is asked for again next time */
  }
});

const CLOSED = { open: false, since: null };

/** Whether anything is sold, and since when. Null when the server could not be reached, which says nothing either way. */
async function askOpen(): Promise<{ open: boolean; since: string | null } | null> {
  try {
    const res = await fetch('/api/billing/checkout');
    if (!res.ok) return CLOSED;
    const answer = (await res.json().catch(() => null)) as { open?: unknown; since?: unknown } | null;
    return answer?.open === true && typeof answer.since === 'string' ? { open: true, since: answer.since } : CLOSED;
  } catch {
    return null;
  }
}

async function askPaid(): Promise<string[] | null> {
  try {
    if ((await databaseStep()) < NEEDS.projects) return [];
    return (await rpc<{ paid: string[] }>('saas_gl_paid', {})).paid;
  } catch {
    return null;
  }
}

const whoIsIt = () => useCloud.getState().session?.user.id ?? null;

/** Asks the server again. Both answers land together. */
export async function refreshPayments(): Promise<void> {
  const user = whoIsIt();
  const [shop, paid] = await Promise.all([askOpen(), askPaid()]);
  if (whoIsIt() !== user) return; // someone else signed in meanwhile, and that asks again
  const was = usePayments.getState();
  usePayments.setState({ user, asked: was.asked || shop !== null, open: shop ? shop.open : was.open, since: shop ? shop.since : was.since, paid: paid ?? (was.user === user ? was.paid : []) });
}

/** Asks once for everyone who opens the app, and again when someone signs in or out. */
export function initPayments(): () => void {
  let asked: string | null | undefined;
  const look = () => {
    const { ready, session, account } = useCloud.getState();
    if (!ready) return;
    const plan = account?.effective ?? (session ? null : 'free');
    if (plan && plan !== usePayments.getState().plan) usePayments.setState({ plan });
    const user = whoIsIt();
    if (user === asked) return;
    asked = user;
    void refreshPayments();
  };
  look();
  return useCloud.subscribe(look);
}

/** Goes to Stripe's page to pay for a project or for 'team'. */
function leaveToPay(what: string, url: string): void {
  usePayments.setState({ leftFor: what });
  window.location.assign(url);
}

/**
 * Remembers that this person just paid, until Stripe confirms it. Only right after they left to pay: opening the
 * thank-you page again later, from the history or a bookmark, is not a payment.
 */
export function paymentSent(what: string): void {
  if (usePayments.getState().leftFor === what) usePayments.setState((k) => ({ leftFor: null, sent: { ...k.sent, [what]: Date.now() } }));
}

/** Forgets it, once Stripe confirmed. */
export function paymentArrived(what: string): void {
  if (what in usePayments.getState().sent) usePayments.setState(({ sent: { [what]: _, ...rest } }) => ({ sent: rest }));
}

/** True while a payment is on its way. Keeps asking, so what was paid for opens by itself. */
export function useOnItsWay(what: string): boolean {
  const sent = usePayments((k) => k.sent);
  const paid = usePayments((k) => k.paid.includes(what));
  const team = useCloud((s) => subscribed(s.account));
  const waiting = !(what === 'team' ? team : paid) && onItsWay(sent, what);
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => void (what === 'team' ? refreshAccount() : refreshPayments()), 10_000);
    return () => window.clearInterval(t);
  }, [waiting, what]);
  return waiting;
}

/** True when this person already paid for the project. */
export const isPaid = (id: string | undefined): boolean => !!id && usePayments.getState().paid.includes(id);

/** Whether part of this project's recommendation waits for a payment. */
export function useLocked(study: Study | undefined): boolean {
  const known = usePayments();
  const visitor = useCloud((s) => s.ready && !s.session);
  const plan = useCloud((s) => s.account?.effective);
  return !!study && isLocked(study, plan ?? (visitor ? 'free' : known.plan), known);
}

/** Opens Stripe's page to pay once for one project. */
export async function payForProject(study: Pick<Study, 'id' | 'name'>): Promise<void> {
  const { url } = await api<{ url: string }>('/api/billing/checkout', { project: { id: study.id, name: study.name } });
  leaveToPay(study.id, url);
}

/** Opens Stripe's page to buy the Team plan. */
export async function payForTeam(billing: Billing): Promise<void> {
  const { url } = await api<{ url: string }>('/api/billing/checkout', { plan: 'team', billing });
  leaveToPay('team', url);
}

/** The next thing this person can do about the Team plan. */
export function useTeamStep(): TeamStep {
  const account = useCloud((s) => s.account);
  const open = usePayments((s) => s.open);
  const trials = useAbility(NEEDS.projects, !!account);
  return teamStep(account, { open, trials });
}

/** The one free Team trial, for someone who began on Free. */
export async function startTeamTrial(): Promise<Account> {
  try {
    const account = await rpc<Account>('saas_gl_trial', {});
    useCloud.setState({ account });
    return account;
  } catch (e) {
    if (e instanceof Error && /trial used/.test(e.message)) throw new Error('You have had your free Team trial already.');
    throw e;
  }
}
