import { describe, expect, it } from 'vitest';
import { isLocked, onItsWay, planSummary, subscribed, teamStep, type Sales } from './unlock';

const since = '2027-01-10T09:00:00.000Z';
const sales: Sales = { open: true, since, paid: ['study_paid'] };
const study = { id: 'study_a', sample: false, createdAt: '2027-01-11T09:00:00.000Z' };
const free = { plan: 'free', status: 'free', trialEndsAt: null, trialExpired: false, currentPeriodEnd: null };
const trial = { ...free, plan: 'team', status: 'trialing', trialEndsAt: '2027-01-20T00:00:00.000Z' };

describe('isLocked', () => {
  it('holds part of a new project back on Free once projects are sold', () => {
    expect(isLocked(study, 'free', sales)).toBe(true);
  });
  it('holds nothing back while nothing can be bought, or while that is unknown', () => {
    expect(isLocked(study, 'free', { ...sales, open: false })).toBe(false);
    expect(isLocked(study, 'free', { ...sales, since: null })).toBe(false);
  });
  it('leaves projects from before that day open', () => {
    expect(isLocked({ ...study, createdAt: '2027-01-09T09:00:00.000Z' }, 'free', sales)).toBe(false);
    // The database writes its times with a zone and more digits.
    expect(isLocked({ ...study, createdAt: '2027-01-10T08:59:59.000Z' }, 'free', { ...sales, since: '2027-01-10T11:00:00.123456+02:00' })).toBe(false);
  });
  it('opens a paid project, the example, someone else’s project and every project on a paid plan', () => {
    expect(isLocked({ ...study, id: 'study_paid' }, 'free', sales)).toBe(false);
    expect(isLocked({ ...study, sample: true }, 'free', sales)).toBe(false);
    expect(isLocked({ ...study, team: { id: 't1', role: 'member' } as never }, 'free', sales)).toBe(false);
    expect(isLocked(study, 'team', sales)).toBe(false);
    expect(isLocked(study, 'starter', sales)).toBe(false);
  });
  it('keeps the owner’s own shared project closed until it is paid for', () => {
    expect(isLocked({ ...study, team: { id: 't1', role: 'owner' } as never }, 'free', sales)).toBe(true);
  });
});

describe('subscribed', () => {
  it('knows a plan that renews from a trial without a card', () => {
    expect(subscribed(trial)).toBe(false);
    expect(subscribed({ ...trial, currentPeriodEnd: '2027-01-20T00:00:00.000Z' })).toBe(true);
    expect(subscribed({ ...free, plan: 'team', status: 'active' })).toBe(true);
    expect(subscribed({ ...free, plan: 'team', status: 'past_due' })).toBe(true);
    expect(subscribed({ ...free, plan: 'team', status: 'canceled', currentPeriodEnd: since })).toBe(false);
    expect(subscribed(null)).toBe(false);
  });
});

describe('planSummary', () => {
  const soon = new Date(Date.now() + 3 * 86_400_000 - 1000).toISOString();
  const kept = { ...trial, trialEndsAt: soon, currentPeriodEnd: soon };
  it('says what happens after the trial, also when it was cancelled', () => {
    expect(planSummary({ ...trial, trialEndsAt: soon }, 'Team')?.text).toBe('Team trial: 3 days left. No card on file.');
    expect(planSummary(kept, 'Team')?.text).toBe('Team trial: 3 days left, then your subscription starts.');
    expect(planSummary({ ...kept, cancelAtPeriodEnd: true }, 'Team')?.text).toBe('Team trial: 3 days left. You cancelled, so nothing is charged after that.');
  });
  it('says for two weeks that a plan ended, then stops', () => {
    const ago = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    expect(planSummary({ ...trial, trialExpired: true, trialEndsAt: ago(2) }, 'Team')?.text).toContain('trial has ended');
    expect(planSummary({ ...trial, trialExpired: true, trialEndsAt: ago(20) }, 'Team')).toBeNull();
    expect(planSummary({ ...free, plan: 'team', status: 'canceled', currentPeriodEnd: ago(2) }, 'Team')?.text).toContain('subscription has ended');
    expect(planSummary({ ...free, plan: 'team', status: 'canceled', currentPeriodEnd: ago(20) }, 'Team')).toBeNull();
    expect(planSummary({ ...free, plan: 'team', status: 'past_due' }, 'Team')?.tone).toBe('warn');
  });
  it('says when a cancelled plan ends, and stays quiet when all is well', () => {
    const active = { ...free, plan: 'team', status: 'active', currentPeriodEnd: '2027-02-03T12:00:00.000Z' };
    expect(planSummary({ ...active, cancelAtPeriodEnd: true }, 'Team')?.text).toBe('Team ends on Feb 3, 2027. You can take it up again from billing until then.');
    expect(planSummary(active, 'Team')).toBeNull();
    expect(planSummary(free, 'Free')).toBeNull();
  });
});

describe('onItsWay', () => {
  it('holds the pay button back for half an hour after someone paid, for that project only', () => {
    const now = Date.now();
    expect(onItsWay({ study_a: now - 60_000 }, 'study_a', now)).toBe(true);
    expect(onItsWay({ study_a: now - 60_000 }, 'study_b', now)).toBe(false);
    expect(onItsWay({ study_a: now - 31 * 60_000 }, 'study_a', now)).toBe(false);
    expect(onItsWay({}, 'constructor', now)).toBe(false);
  });
});

describe('teamStep', () => {
  const now = { open: true, trials: true };
  it('offers the trial once, then the plan', () => {
    expect(teamStep(null, now)).toBe('signUp');
    expect(teamStep(free, now)).toBe('tryIt');
    expect(teamStep(trial, now)).toBe('buy');
    expect(teamStep({ ...trial, trialExpired: true }, now)).toBe('buy');
    expect(teamStep({ ...free, plan: 'team', status: 'active' }, now)).toBe('manage');
    expect(teamStep({ ...free, plan: 'team', status: 'canceled' }, now)).toBe('buy');
  });
  it('never offers something that can’t be bought yet', () => {
    const closed = { open: false, trials: false };
    expect(teamStep(null, closed)).toBe('signUp');
    expect(teamStep(free, closed)).toBe('wait');
    expect(teamStep(trial, closed)).toBe('onTrial');
    expect(teamStep({ ...trial, trialExpired: true }, closed)).toBe('wait');
    expect(teamStep(free, { open: false, trials: true })).toBe('tryIt');
  });
});
