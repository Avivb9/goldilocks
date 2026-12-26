import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { buyersFrom, comparePlans, featureShares, fitToday, splitToday, sweepPrice } from './packModel';
import { addFeatures, changesFrom, changeText, deleteOption, openOption, packFacts, planProblems, rebase, removeFeature, saveOption, sellOption, setDraft, setToday, startPack, suggestName, toggleCompare, triedPlans, verdictOf } from './pack';
import type { Pack, Plan, Segment, VWResponse } from './types';

/** Buyers who say prices around one number, with a bit of spread, so the right answer is known. */
function buyers(n: number, around: number, segment: Segment = 'smb', more: (i: number) => Partial<VWResponse> = () => ({})): VWResponse[] {
  return Array.from({ length: n }, (_, i) => {
    const x = around * (0.75 + (0.5 * i) / (n - 1));
    return { id: `${segment}-${around}-${i}`, segment, tooCheap: x * 0.5, cheap: x * 0.8, expensive: x * 1.2, tooExpensive: x * 1.6, submittedAt: '2026-01-01T00:00:00Z', source: 'link', ...more(i) };
  });
}
const plan = (id: string, price: number, patch: Partial<Plan> = {}): Plan => ({ id, name: id, price, seatLimit: null, features: [], ...patch });
const pack = (today: Plan[], patch: Partial<Pack> = {}): Pack => ({ features: [], today, surveyed: today[0].id, options: [], compare: [], market: {}, ...patch });
const at = (p: Pack, price: number, id = p.surveyed) => p.today.map((x) => (x.id === id ? { ...x, price } : x));

describe('two different companies', () => {
  // The same change, from $50 to $70, for two sets of buyers.
  const rich = buyers(120, 80, 'ent');
  const poor = buyers(120, 45, 'smb');
  const p = pack([plan('Pro', 50)]);

  it('gives different results for the same price change', () => {
    const a = comparePlans(rich, p, at(p, 70));
    const b = comparePlans(poor, p, at(p, 70));
    expect(verdictOf(a.revenue!)).toBe('more');
    expect(verdictOf(b.revenue!)).toBe('less');
    expect(a.leave.high).toBeLessThan(b.leave.low);
  });

  it('can be explained: the buyers who leave are the ones who find it too expensive', () => {
    const b = comparePlans(poor, p, at(p, 70));
    expect(b.reasons[0].kind).toBe('price');
    expect(b.bySize.smb.leave.mid).toBeGreaterThan(0.4);
    expect(b.bySize.ent.answers).toBe(0);
  });
});

describe('comparing plans', () => {
  const rs = buyers(100, 100);
  const p = pack([plan('Pro', 90)]);

  it('says nothing changes when nothing changed', () => {
    const r = comparePlans(rs, p, p.today);
    expect(r.revenue).toEqual({ low: 0, mid: 0, high: 0 });
    expect(r.leave.high).toBe(0);
    expect(verdictOf(r.revenue!)).toBe('same');
  });

  it('gives a range, not one figure', () => {
    const r = comparePlans(rs, p, at(p, 120));
    expect(r.revenue!.high - r.revenue!.low).toBeGreaterThan(0.02);
    expect(r.revenue!.low).toBeLessThanOrEqual(r.revenue!.mid);
    expect(r.revenue!.mid).toBeLessThanOrEqual(r.revenue!.high);
  });

  it('gives the same result every time', () => {
    expect(comparePlans(rs, p, at(p, 120))).toEqual(comparePlans(buyers(100, 100), p, at(p, 120)));
  });

  it('loses more buyers the higher the price', () => {
    const leave = [95, 110, 130, 160].map((x) => comparePlans(rs, p, at(p, x)).leave.mid);
    expect([...leave].sort((a, b) => a - b)).toEqual(leave);
    expect(leave[3]).toBeGreaterThan(0.6);
  });

  it('loses buyers who doubt a price that is too low', () => {
    const r = comparePlans(rs, p, at(p, 40));
    expect(r.reasons[0].kind).toBe('doubt');
    expect(r.leave.mid).toBeGreaterThan(0.2);
  });

  it('gives a price rise no credit for buyers who find today’s price too cheap', () => {
    // Large companies who would not trust $90 or less. People already buy at $90, so they count as buyers today.
    const large = buyers(40, 260, 'ent');
    const mixed = [...rs, ...large];
    const sold = pack([plan('Pro', 90)], { market: { perSeat: true } });
    const up = comparePlans(mixed, sold, at(sold, 100));
    expect(up.join.high).toBe(0);
    expect(up.revenue!.high).toBeLessThan(100 / 90 - 1 + 0.005);
    // Going below today's price can still lose buyers who trusted today's.
    expect(comparePlans(mixed, sold, at(sold, 45)).leave.mid).toBeGreaterThan(0);
    // With nothing on sale there is no price that people already trust.
    const idea = pack([plan('Pro', 90)], { unsold: true });
    expect(comparePlans(mixed, idea, at(idea, 170)).join.high).toBeGreaterThan(0);
  });

  it('adds up: staying, leaving and joining make the change in revenue', () => {
    const r = comparePlans(rs, p, at(p, 110));
    expect(r.from.stay.mid + r.from.leave.mid + r.from.join.mid).toBeCloseTo(r.revenue!.mid, 1);
    const picked = Object.values(r.picksThen).reduce((a, b) => a + b, 0);
    expect(picked + r.noneThen).toBeCloseTo(1, 5);
    expect(r.reasons.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 5);
  });

  it('has no revenue figure when nobody buys today', () => {
    const none = pack([plan('Pro', 5000)]);
    expect(comparePlans(rs, none, at(none, 100)).revenue).toBeNull();
  });

  it('counts sizes by the mix that was typed in', () => {
    const two = [...buyers(60, 100, 'smb'), ...buyers(60, 200, 'ent')];
    const small = pack([plan('Pro', 90)], { market: { mix: { smb: 0.95, mid: 0, ent: 0.05 } } });
    const large = pack([plan('Pro', 90)], { market: { mix: { smb: 0.05, mid: 0, ent: 0.95 } } });
    expect(comparePlans(two, small, at(small, 150)).revenue!.mid).toBeLessThan(comparePlans(two, large, at(large, 150)).revenue!.mid);
  });
});

describe('features', () => {
  const features = [
    { id: 'sso', name: 'SSO' },
    { id: 'api', name: 'API' },
  ];
  it('uses what buyers said, then what was typed in, then an assumed value', () => {
    const asked = buyers(100, 100, 'smb', (i) => ({ must: i < 30 ? ['sso'] : [], extra: i < 50 ? ['sso'] : [] }));
    expect(featureShares(asked, features).sso).toMatchObject({ must: 0.3, extra: 0.5, asked: 100, mustKind: 'measured' });
    // Nobody could pick API, so it was not in the survey.
    expect(featureShares(asked, features).api.mustKind).toBe('assumed');
    expect(featureShares(buyers(10, 100), [{ id: 'sso', name: 'SSO', must: 0.4 }]).sso).toMatchObject({ must: 0.4, mustKind: 'entered', extraKind: 'assumed' });
  });

  it('wins buyers who could not do without a missing feature', () => {
    const rs = buyers(100, 100, 'smb', (i) => ({ must: i % 4 === 0 ? ['sso'] : [], extra: [] }));
    const p = pack([plan('Pro', 90)], { features });
    const r = comparePlans(rs, p, [plan('Pro', 90, { features: ['sso'] })]);
    expect(r.join.mid).toBeGreaterThan(0.25);
    expect(r.leave.high).toBe(0);
    expect(comparePlans(rs, p, p.today).reasons[0]).toMatchObject({ kind: 'must', featureId: 'sso' });
  });

  it('lets a wanted feature carry a higher price', () => {
    const rs = buyers(100, 100, 'smb', () => ({ must: [], extra: ['api'] }));
    const p = pack([plan('Pro', 100)], { features });
    const bare = comparePlans(rs, p, [plan('Pro', 115)]);
    const richer = comparePlans(rs, p, [plan('Pro', 115, { features: ['api'] })]);
    expect(richer.revenue!.mid).toBeGreaterThan(bare.revenue!.mid + 0.05);
  });

  it('stops companies that outgrow the user limit', () => {
    const rs = buyers(100, 100, 'ent');
    const p = pack([plan('Pro', 90)]);
    const r = comparePlans(rs, p, [plan('Pro', 90, { seatLimit: 20 })]);
    expect(r.leave.mid).toBeGreaterThan(0.9);
    expect(r.reasons[0].kind).toBe('seats');
  });
});

describe('several plans', () => {
  const rs = [...buyers(80, 60, 'smb'), ...buyers(80, 110, 'mid')];
  const today = [plan('Basic', 30, { share: 0.6 }), plan('Pro', 60, { share: 0.4 })];
  it('matches the split of customers that was typed in', () => {
    const p = pack(today, { surveyed: 'Pro' });
    const fit = fitToday(rs, p)!;
    expect(fit.off).toBeLessThan(0.05);
    expect(fit.got.Basic).toBeCloseTo(0.6, 1);
    expect(splitToday(today).typed).toBe(true);
  });
  it('assumes an even split until then', () => {
    const { split, typed } = splitToday([plan('a', 1), plan('b', 2)]);
    expect(typed).toBe(false);
    expect(split).toEqual({ a: 0.5, b: 0.5 });
  });
  it('sends some buyers to the cheaper plan when the dearer one goes up', () => {
    const p = pack(today, { surveyed: 'Pro' });
    const r = comparePlans(rs, p, at(p, 75));
    expect(r.switchPlan).toBeGreaterThan(0.02);
    expect(r.picksThen.Basic).toBeGreaterThan(r.picksToday.Basic);
  });
});

describe('a price sweep', () => {
  it('agrees with a single comparison and finds a strongest stretch', () => {
    const rs = buyers(120, 100);
    const p = pack([plan('Pro', 80)]);
    const s = sweepPrice(rs, p, p.today, 'Pro', [60, 80, 100, 120, 160]);
    expect(s.points[1]).toMatchObject({ low: 0, mid: 0, high: 0 });
    expect(s.points[3].mid).toBeCloseTo(comparePlans(rs, p, at(p, 120)).revenue!.mid, 5);
    expect(s.strongest![0]).toBeGreaterThanOrEqual(80);
    expect(s.strongest![1]).toBeLessThanOrEqual(160);
  });
});

describe('labels on every number', () => {
  it('says measured, estimated, typed in or assumed, with a source', () => {
    const study = seedStudies()[0];
    const answers = buyersFrom(study.responses).map(({ must: _m, extra: _e, ...r }) => r);
    const p = pack([plan('Pro', 79), plan('Business', 199)], { features: [{ id: 'sso', name: 'SSO', must: 0.2 }], market: { worth: 0.2 } });
    const facts = packFacts(study, p, answers, comparePlans(answers, p, at(p, 99)));
    expect(facts.every((f) => f.source.length > 10 && f.display.length > 0)).toBe(true);
    const kind = (k: string) => facts.find((f) => f.key === k)?.kind;
    expect(kind('buyers')).toBe('measured');
    expect(kind('revenue')).toBe('estimated');
    expect(kind('price.Pro')).toBe('entered');
    expect(kind('split')).toBe('assumed');
    expect(kind('must.sso')).toBe('entered');
    expect(kind('extra.sso')).toBe('assumed');
    expect(kind('worth')).toBe('entered');
    expect(new Set(facts.map((f) => f.key)).size).toBe(facts.length);
  });
});

describe('plans and options', () => {
  const base = pack([plan('Basic', 30), plan('Pro', 60, { features: ['a'] })], { surveyed: 'Pro', features: [{ id: 'a', name: 'A' }] });
  const m = (v: number) => `$${v}`;

  it('starts with one change to look at', () => {
    const p = startPack([plan('Pro', 60)], 'Pro', 72.4);
    expect(triedPlans(p)[0].price).toBe(72);
    expect(triedPlans(startPack([plan('Pro', 72)], 'Pro', 72.4))[0].price).toBe(79);
  });

  it('saves, opens, compares and deletes without touching today', () => {
    let p = setDraft(base, at(base, 75));
    p = saveOption(p, suggestName(p, triedPlans(p), m), '');
    expect(p.options[0].name).toBe('Pro at $75');
    p = saveOption(setDraft(p, at(base, 85)), 'Pro at $75', '');
    expect(p.options[1].name).toBe('Pro at $75 2');
    expect(p.compare).toHaveLength(2);
    p = openOption(p, p.options[0].id);
    expect(triedPlans(p)[1].price).toBe(75);
    p = deleteOption(p, p.options[0].id);
    expect(p.opened).toBeUndefined();
    expect(p.today).toEqual(base.today);
    p = toggleCompare(p, 'x');
    p = toggleCompare(p, 'y');
    expect(toggleCompare(p, 'z')).toBe(p);
  });

  it('keeps the old plans as an option when an option goes on sale', () => {
    let p = saveOption(setDraft(base, at(base, 75)), 'New', '');
    p = sellOption(p, p.options[0].id);
    expect(p.today[1].price).toBe(75);
    expect(p.options).toHaveLength(1);
    expect(p.options[0].plans[1].price).toBe(60);
    expect(p.draft).toBeUndefined();
  });

  it('carries a correction of today over to options, but not over what they changed', () => {
    const option = at(base, 75);
    const fixed = rebase(option, base.today, [plan('Basic', 35), plan('Pro', 65, { features: ['a', 'b'] }), plan('Max', 200)]);
    expect(fixed.map((x) => x.price)).toEqual([35, 75, 200]);
    expect(fixed[1].features).toEqual(['a', 'b']);
    const p = setToday(setDraft(base, option), [plan('Basic', 35), base.today[1]]);
    expect(triedPlans(p).map((x) => x.price)).toEqual([35, 75]);
    expect(setToday(base, [plan('Solo', 10)]).surveyed).toBe('Solo');
  });

  it('adds pasted features once and removes them everywhere', () => {
    const { pack: p, added } = addFeatures(base, ['SSO', ' sso ', 'A', 'Audit logs']);
    expect(added.map((f) => f.id)).toEqual(['sso', 'audit-logs']);
    expect(removeFeature(p, 'a').today[1].features).toEqual([]);
  });

  it('lists each change on its own', () => {
    const next = [plan('Pro', 75, { features: [] }), plan('Max', 200)];
    expect(changesFrom(base, next, m).map((c) => c.text)).toEqual(['Pro from $60 to $75', 'Taking A out of Pro', 'Adding Max at $200', 'Dropping Basic']);
  });

  it('says a range in words', () => {
    expect(changeText({ low: 0.03, mid: 0.05, high: 0.09 })).toBe('3% to 9% more');
    expect(changeText({ low: -0.14, mid: -0.1, high: -0.06 })).toBe('6% to 14% less');
    expect(changeText({ low: -0.09, mid: 0, high: 0.07 })).toBe('9% less to 7% more');
    expect(changeText({ low: 0.001, mid: 0, high: 0.07 })).toBe('up to 7% more');
    expect(changeText({ low: 0, mid: 0, high: 0 })).toBe('about the same');
  });

  it('names what is missing from a plan', () => {
    expect(planProblems([])).toHaveLength(1);
    expect(planProblems([plan('A', 1), plan('a', 0)])).toEqual(['Give every plan a price above zero.', 'Two plans have the same name.']);
  });
});
