import { clamp, hashString, mulberry32, normal } from './rng';
import { SEGMENTS, type Pack, type PackFeature, type Plan, type Segment, type SegmentMix, type VWResponse } from './types';
import { quantile, trimOutliers } from './vanWestendorp';

/**
 * How buyers react to a set of plans, worked out from a project's own answers.
 *
 * Every answer is one buyer. For the plan the survey asked about, the price where they stop lies between
 * the one they called expensive and the one they called too expensive. Other plans are worth more or less
 * to them depending on the features they want. They take the plan that leaves them best off, or none.
 *
 * Nobody knows exactly where in that gap people stop, and another group would answer a little differently.
 * So the comparison is repeated many times with both of those changed, and the result is a range.
 */

/** Starting values for what the answers can't tell. Each one can be changed. */
export const ASSUMED = {
  must: 0.05,
  extra: 0.25,
  worth: 0.1,
  seats: { smb: 5, mid: 25, ent: 120 } as Record<Segment, number>,
};

/** One bit for each feature. */
export const MAX_FEATURES = 30;
export const MAX_PLANS = 6;
/** Fewer answers than this from one company size say little about that size. */
export const FEW_ANSWERS = 20;

const STOPS = 11;
const REPEATS = 242;

/** The middle eight in ten of the repeats, and their middle. */
export interface Span {
  low: number;
  mid: number;
  high: number;
}

export interface SizeResult {
  answers: number;
  /** Share of today's customers of this size who would stop buying. */
  leave: Span;
  /** New customers of this size, as a share of today's. */
  join: Span;
  /** Share of all buyers this size who buy today, and with the change. */
  buyToday: number;
  buyThen: number;
}

export type ReasonKind = 'price' | 'doubt' | 'must' | 'seats';
export interface Reason {
  kind: ReasonKind;
  /** The missing feature, for 'must'. */
  featureId?: string;
  /** Share of the buyers who buy nothing. */
  share: number;
}

export interface PackResult {
  /** Change in revenue from new buyers, as a share of today's. Null when nobody buys today's plans. */
  revenue: Span | null;
  /** Where that change comes from. The three add up to it. */
  from: { stay: Span; leave: Span; join: Span };
  leave: Span;
  join: Span;
  /** Today's customers who would take another plan instead, as a share of today's customers. */
  switchPlan: number;
  /** The same, for those who end up on a dearer or a cheaper plan. */
  moveUp: number;
  moveDown: number;
  /** Share of the new customers who would still take the same plan at a price 20% higher. */
  room: number;
  /** What a customer pays on average, in the project's currency and period. 0 when nobody buys. */
  paidToday: number;
  paidThen: number;
  bySize: Record<Segment, SizeResult>;
  /** Share of all buyers who take each plan, by plan id. */
  picksToday: Record<string, number>;
  picksThen: Record<string, number>;
  picksBySize: Record<Segment, Record<string, number>>;
  /** Why the rest buy nothing, most common first. */
  reasons: Reason[];
  /** Share of all buyers who buy nothing. */
  noneToday: number;
  noneThen: number;
}

const keptCache = new WeakMap<VWResponse[], VWResponse[]>();
/** The answers to work with, without the extreme ones unless asked. The same list comes back each time, so results can be kept. */
export function buyersFrom(responses: VWResponse[], trim = true): VWResponse[] {
  if (!trim) return responses;
  let kept = keptCache.get(responses);
  if (!kept) keptCache.set(responses, (kept = trimOutliers(responses).kept));
  return kept;
}

// ---- Buyers -------------------------------------------------------------------------------------

export interface FeatureShares {
  must: number;
  extra: number;
  /** Buyers asked about features, or 0 when the shares were typed in or assumed. */
  asked: number;
  mustKind: 'measured' | 'entered' | 'assumed';
  extraKind: 'measured' | 'entered' | 'assumed';
}

/** What is known about each feature: counted from the answers, typed in, or assumed. */
export function featureShares(responses: VWResponse[], features: PackFeature[]): Record<string, FeatureShares> {
  const asked = responses.filter((r) => r.must || r.extra);
  const out: Record<string, FeatureShares> = {};
  for (const f of features) {
    // A feature added after the survey went out was never asked about.
    const known = (f.asked && asked.length > 0) || asked.some((r) => r.must?.includes(f.id) || r.extra?.includes(f.id));
    if (known) {
      const count = (k: 'must' | 'extra') => asked.filter((r) => r[k]?.includes(f.id)).length / asked.length;
      out[f.id] = { must: count('must'), extra: count('extra'), asked: asked.length, mustKind: 'measured', extraKind: 'measured' };
    } else {
      out[f.id] = {
        must: f.must ?? ASSUMED.must,
        extra: f.extra ?? ASSUMED.extra,
        asked: 0,
        mustKind: f.must === undefined ? 'assumed' : 'entered',
        extraKind: f.extra === undefined ? 'assumed' : 'entered',
      };
    }
  }
  return out;
}

interface Buyers {
  n: number;
  size: Uint8Array;
  tooCheap: Float64Array;
  expensive: Float64Array;
  tooExpensive: Float64Array;
  seats: Float64Array;
  must: Uint32Array;
  extra: Uint32Array;
  weight: Float64Array;
}

const chance = (key: string) => hashString(key) / 4294967296;

/** Company sizes among buyers: typed in, or the mix in the answers. Sizes nobody answered for count as none. */
export function buyerMix(responses: VWResponse[], mix?: SegmentMix): SegmentMix {
  const n = { smb: 0, mid: 0, ent: 0 };
  for (const r of responses) n[r.segment]++;
  const raw = SEGMENTS.map((s) => (n[s] === 0 ? 0 : mix ? Math.max(0, mix[s]) : n[s]));
  const total = raw.reduce((a, b) => a + b, 0);
  const from = total > 0 ? raw : SEGMENTS.map((s) => n[s]);
  const sum = from.reduce((a, b) => a + b, 0) || 1;
  return { smb: from[0] / sum, mid: from[1] / sum, ent: from[2] / sum };
}

function makeBuyers(responses: VWResponse[], pack: Pick<Pack, 'features' | 'market'>): Buyers {
  const n = responses.length;
  const features = pack.features.slice(0, MAX_FEATURES);
  const shares = featureShares(responses, features);
  const mix = buyerMix(responses, pack.market.mix);
  const count = { smb: 0, mid: 0, ent: 0 };
  for (const r of responses) count[r.segment]++;
  const b: Buyers = {
    n,
    size: new Uint8Array(n),
    tooCheap: new Float64Array(n),
    expensive: new Float64Array(n),
    tooExpensive: new Float64Array(n),
    seats: new Float64Array(n),
    must: new Uint32Array(n),
    extra: new Uint32Array(n),
    weight: new Float64Array(n),
  };
  responses.forEach((r, i) => {
    b.size[i] = SEGMENTS.indexOf(r.segment);
    b.tooCheap[i] = r.tooCheap;
    b.expensive[i] = r.expensive;
    b.tooExpensive[i] = r.tooExpensive;
    const typical = pack.market.seats?.[r.segment] ?? ASSUMED.seats[r.segment];
    b.seats[i] = Math.max(1, Math.round(typical * Math.exp(0.5 * normal(mulberry32(hashString(`${r.id}|seats`))))));
    b.weight[i] = (mix[r.segment] * n) / Math.max(1, count[r.segment]);
    const asked = !!(r.must || r.extra);
    features.forEach((f, k) => {
      const s = shares[f.id];
      const own = asked && s.mustKind === 'measured';
      if (own ? r.must?.includes(f.id) : chance(`${r.id}|${f.id}|must`) < s.must) b.must[i] |= 1 << k;
      if (own ? r.extra?.includes(f.id) : chance(`${r.id}|${f.id}|extra`) < s.extra) b.extra[i] |= 1 << k;
    });
  });
  return b;
}

const buyersCache = new WeakMap<VWResponse[], Map<string, Buyers>>();
function buyersOf(responses: VWResponse[], pack: Pick<Pack, 'features' | 'market'>): Buyers {
  let known = buyersCache.get(responses);
  if (!known) buyersCache.set(responses, (known = new Map()));
  const key = JSON.stringify([pack.features.map((f) => [f.id, f.must, f.extra, f.asked]), pack.market]);
  let b = known.get(key);
  if (!b) {
    if (known.size > 12) known.clear();
    known.set(key, (b = makeBuyers(responses, pack)));
  }
  return b;
}

// ---- Choices ------------------------------------------------------------------------------------

const bits = (v: number) => {
  let x = v >>> 0;
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

interface Offer {
  id: string;
  price: number;
  seatLimit: number;
  mask: number;
  /** What the plan is worth to each buyer, as a share of the plan the survey asked about. */
  worth: Float64Array;
  surveyed: boolean;
  /**
   * The price this plan sells at today. People already pay it, so nobody is counted as put off because it is
   * too cheap, and a rise gets no credit for winning them. Infinity when nothing is on sale yet.
   */
  trusted: number;
}

function maskOf(plan: Pick<Plan, 'features'>, features: PackFeature[]): number {
  let m = 0;
  features.slice(0, MAX_FEATURES).forEach((f, k) => {
    if (plan.features.includes(f.id)) m |= 1 << k;
  });
  return m >>> 0;
}

function makeOffers(b: Buyers, plans: Plan[], pack: Pack, fit: Record<string, number>): Offer[] {
  const asked = pack.today.find((p) => p.id === pack.surveyed) ?? pack.today[0];
  const base = asked ? maskOf(asked, pack.features) : 0;
  const each = pack.market.worth ?? ASSUMED.worth;
  return plans.map((p) => {
    const mask = maskOf(p, pack.features);
    const more = (mask & ~base) >>> 0;
    const less = (base & ~mask) >>> 0;
    const k = fit[p.id] ?? 1;
    const worth = new Float64Array(b.n);
    for (let i = 0; i < b.n; i++) worth[i] = clamp(1 + each * (bits(b.extra[i] & more) - bits(b.extra[i] & less)), 0.2, 4) * k;
    return { id: p.id, price: p.price, seatLimit: p.seatLimit ?? Infinity, mask, worth, surveyed: p.id === asked?.id, trusted: pack.unsold || !asked ? Infinity : asked.price };
  });
}

/** Which offer each buyer takes, or -1. "stop" says where between expensive and too expensive people stop. */
function choose(b: Buyers, offers: Offer[], stop: number): Int8Array {
  const pick = new Int8Array(b.n).fill(-1);
  for (let i = 0; i < b.n; i++) {
    let best = -1;
    const limit = b.expensive[i] + stop * (b.tooExpensive[i] - b.expensive[i]);
    for (let p = 0; p < offers.length; p++) {
      const o = offers[p];
      if ((b.must[i] & ~o.mask) !== 0 || b.seats[i] > o.seatLimit) continue;
      const w = o.worth[i];
      const doubt = b.tooCheap[i] * w;
      if (o.surveyed && o.price <= doubt && doubt < o.trusted) continue;
      const left = limit * w - o.price;
      if (left >= 0 && left > best) {
        best = left;
        pick[i] = p;
      }
    }
  }
  return pick;
}

const stopAt = (k: number) => k / (STOPS - 1);

/** Paid by buyer i for the offer they take. */
const pays = (b: Buyers, offers: Offer[], pick: number, i: number, perSeat: boolean) => (pick < 0 ? 0 : offers[pick].price * (perSeat ? b.seats[i] : 1));

/** The repeats: which stopping point each one uses, and how often each answer is drawn. */
let drawsCache: { n: number; stop: Uint8Array; times: Uint8Array } | null = null;
function drawsFor(n: number) {
  if (drawsCache?.n === n) return drawsCache;
  const rng = mulberry32(hashString(`goldilocks|${n}`));
  const stop = new Uint8Array(REPEATS);
  const times = new Uint8Array(REPEATS * n);
  for (let r = 0; r < REPEATS; r++) {
    // Evenly spread, so every stopping point is used as often as any other.
    stop[r] = r % STOPS;
    for (let i = 0; i < n; i++) times[r * n + Math.floor(rng() * n)]++;
  }
  return (drawsCache = { n, stop, times });
}

const spanOf = (values: number[]): Span => {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  return s.length ? { low: quantile(s, 0.1), mid: quantile(s, 0.5), high: quantile(s, 0.9) } : { low: 0, mid: 0, high: 0 };
};

// ---- Matching today -----------------------------------------------------------------------------

export interface Fit {
  /** Multiplies what each plan is worth, by plan id. */
  worth: Record<string, number>;
  /** The plan split the model gives after matching, by plan id. */
  got: Record<string, number>;
  /** The largest difference left between that and what was typed in. */
  off: number;
}

/** The answers can't be matched with the split of customers, so the comparison starts from something else than reality. */
export const poorFit = (fit: Fit | null) => !!fit && fit.off > 0.08;

/**
 * How new customers split over today's plans, adding up to 1. Typed in, or an even split until someone does.
 * Without it the model would send nearly everyone to the cheapest plan, which is not what real companies see.
 */
export function splitToday(today: Plan[]): { split: Record<string, number>; typed: boolean } {
  const typed = today.length > 0 && today.every((p) => p.share !== undefined) && today.some((p) => p.share! > 0);
  const total = typed ? today.reduce((s, p) => s + p.share!, 0) : today.length;
  return { split: Object.fromEntries(today.map((p) => [p.id, (typed ? p.share! : 1) / total])), typed };
}

const fitCache = new WeakMap<VWResponse[], { key: string; fit: Fit }>();
/** Adjusts what each plan is worth until the model picks today's plans as often as real customers do. */
export function fitToday(responses: VWResponse[], pack: Pack): Fit | null {
  if (pack.today.length < 2 || !responses.length) return null;
  const key = JSON.stringify([pack.today, pack.surveyed, pack.features, pack.market]);
  const known = fitCache.get(responses);
  if (known?.key === key) return known.fit;
  const fit = fitTo(responses, pack, splitToday(pack.today).split);
  fitCache.set(responses, { key, fit });
  return fit;
}

function fitTo(responses: VWResponse[], pack: Pack, target: Record<string, number>): Fit {
  const b = buyersOf(responses, pack);
  const worth: Record<string, number> = Object.fromEntries(pack.today.map((p) => [p.id, 1]));
  const split = () => {
    const offers = makeOffers(b, pack.today, pack, worth);
    const got = new Float64Array(offers.length);
    let all = 0;
    for (const stop of [0.2, 0.5, 0.8]) {
      const pick = choose(b, offers, stop);
      for (let i = 0; i < b.n; i++)
        if (pick[i] >= 0) {
          got[pick[i]] += b.weight[i];
          all += b.weight[i];
        }
    }
    return Object.fromEntries(offers.map((o, p) => [o.id, all ? got[p] / all : 0]));
  };
  const miss = (got: Record<string, number>) => Math.max(...pack.today.map((p) => Math.abs(got[p.id] - target[p.id])));
  let best = { worth: { ...worth }, got: split(), off: 0 };
  best.off = miss(best.got);
  let now = best.got;
  for (let step = 0; step < 60 && best.off > 0.01; step++) {
    const pull = 0.5 / (1 + step / 15);
    for (const p of pack.today) {
      if (p.id === pack.surveyed) continue;
      worth[p.id] = clamp(worth[p.id] * Math.exp(pull * (target[p.id] - now[p.id])), 0.2, 5);
    }
    // The plan the survey asked about is known from the answers, so the others move around it.
    const lead = target[pack.surveyed] - now[pack.surveyed];
    for (const p of pack.today) if (p.id !== pack.surveyed) worth[p.id] = clamp(worth[p.id] * Math.exp(-pull * 0.5 * lead), 0.2, 5);
    now = split();
    const off = miss(now);
    if (off < best.off) best = { worth: { ...worth }, got: now, off };
  }
  return best;
}

// ---- The comparison -----------------------------------------------------------------------------

/** Compares a set of plans with the ones sold today. */
export function comparePlans(responses: VWResponse[], pack: Pack, plans: Plan[]): PackResult {
  const b = buyersOf(responses, pack);
  const fit = fitToday(responses, pack)?.worth ?? {};
  const perSeat = !!pack.market.perSeat;
  const today = makeOffers(b, pack.today, pack, fit);
  const then = makeOffers(b, plans, pack, fit);
  const picks = Array.from({ length: STOPS }, (_, k) => ({ t: choose(b, today, stopAt(k)), o: choose(b, then, stopAt(k)) }));
  const { stop, times } = drawsFor(b.n);

  const rows = { revenue: [] as number[], stay: [] as number[], leaveMoney: [] as number[], joinMoney: [] as number[], leave: [] as number[], join: [] as number[] };
  const sizes = SEGMENTS.map(() => ({ leave: [] as number[], join: [] as number[] }));
  for (let r = 0; r < REPEATS; r++) {
    const { t, o } = picks[stop[r]];
    let base = 0;
    let stay = 0;
    let lost = 0;
    let won = 0;
    const had = [0, 0, 0];
    const gone = [0, 0, 0];
    const fresh = [0, 0, 0];
    for (let i = 0; i < b.n; i++) {
      const times1 = times[r * b.n + i];
      if (!times1) continue;
      const w = times1 * b.weight[i];
      const s = b.size[i];
      const a = w * pays(b, today, t[i], i, perSeat);
      const z = w * pays(b, then, o[i], i, perSeat);
      base += a;
      if (t[i] >= 0) {
        had[s] += w;
        if (o[i] >= 0) stay += z - a;
        else {
          lost -= a;
          gone[s] += w;
        }
      } else if (o[i] >= 0) {
        won += z;
        fresh[s] += w;
      }
    }
    if (base > 0) {
      rows.revenue.push((stay + lost + won) / base);
      rows.stay.push(stay / base);
      rows.leaveMoney.push(lost / base);
      rows.joinMoney.push(won / base);
    }
    const hadAll = had[0] + had[1] + had[2];
    if (hadAll > 0) {
      rows.leave.push((gone[0] + gone[1] + gone[2]) / hadAll);
      rows.join.push((fresh[0] + fresh[1] + fresh[2]) / hadAll);
    }
    for (let s = 0; s < 3; s++)
      if (had[s] > 0) {
        sizes[s].leave.push(gone[s] / had[s]);
        sizes[s].join.push(fresh[s] / had[s]);
      }
  }

  // Averages over the stopping points, for the parts that explain the result.
  const picksToday: Record<string, number> = Object.fromEntries(today.map((p) => [p.id, 0]));
  const picksThen: Record<string, number> = Object.fromEntries(then.map((p) => [p.id, 0]));
  const picksBySize = Object.fromEntries(SEGMENTS.map((s) => [s, Object.fromEntries(then.map((p) => [p.id, 0]))])) as Record<Segment, Record<string, number>>;
  const total = [0, 0, 0];
  const buysToday = [0, 0, 0];
  const buysThen = [0, 0, 0];
  let switched = 0;
  let up = 0;
  let down = 0;
  let room = 0;
  let sumToday = 0;
  let sumThen = 0;
  const why = new Map<string, number>();
  for (let i = 0; i < b.n; i++) total[b.size[i]] += b.weight[i];
  const all = total[0] + total[1] + total[2] || 1;
  picks.forEach(({ t, o }, k) => {
    for (let i = 0; i < b.n; i++) {
      const w = b.weight[i] / STOPS;
      const s = b.size[i];
      if (t[i] >= 0) {
        picksToday[today[t[i]].id] += w / all;
        buysToday[s] += w;
        sumToday += w * pays(b, today, t[i], i, perSeat);
        if (o[i] >= 0 && today[t[i]].id !== then[o[i]].id) {
          switched += w;
          if (then[o[i]].price > today[t[i]].price) up += w;
          if (then[o[i]].price < today[t[i]].price) down += w;
        }
      }
      if (o[i] >= 0) {
        picksThen[then[o[i]].id] += w / all;
        picksBySize[SEGMENTS[s]][then[o[i]].id] += w / (total[s] || 1);
        buysThen[s] += w;
        sumThen += w * pays(b, then, o[i], i, perSeat);
        const limit = b.expensive[i] + stopAt(k) * (b.tooExpensive[i] - b.expensive[i]);
        if (limit * then[o[i]].worth[i] >= then[o[i]].price * 1.2) room += w;
      } else {
        const key = reasonFor(b, then, i, stopAt(k), pack.features);
        why.set(key, (why.get(key) ?? 0) + w);
      }
    }
  });
  const none = [...why.values()].reduce((a, v) => a + v, 0);
  const boughtToday = buysToday[0] + buysToday[1] + buysToday[2];
  const boughtThen = buysThen[0] + buysThen[1] + buysThen[2];

  return {
    revenue: rows.revenue.length >= REPEATS / 2 ? spanOf(rows.revenue) : null,
    from: { stay: spanOf(rows.stay), leave: spanOf(rows.leaveMoney), join: spanOf(rows.joinMoney) },
    leave: spanOf(rows.leave),
    join: spanOf(rows.join),
    switchPlan: boughtToday ? switched / boughtToday : 0,
    moveUp: boughtToday ? up / boughtToday : 0,
    moveDown: boughtToday ? down / boughtToday : 0,
    room: boughtThen ? room / boughtThen : 0,
    paidToday: boughtToday ? sumToday / boughtToday : 0,
    paidThen: boughtThen ? sumThen / boughtThen : 0,
    bySize: Object.fromEntries(
      SEGMENTS.map((s, k) => [
        s,
        {
          answers: responses.reduce((n, r) => n + (r.segment === s ? 1 : 0), 0),
          leave: spanOf(sizes[k].leave),
          join: spanOf(sizes[k].join),
          buyToday: total[k] ? buysToday[k] / total[k] : 0,
          buyThen: total[k] ? buysThen[k] / total[k] : 0,
        },
      ]),
    ) as Record<Segment, SizeResult>,
    picksToday,
    picksThen,
    picksBySize,
    reasons: [...why.entries()]
      .map(([key, v]) => {
        const [kind, featureId] = key.split('|');
        return { kind: kind as ReasonKind, featureId: featureId || undefined, share: none ? v / none : 0 };
      })
      .sort((a, z) => z.share - a.share),
    noneToday: 1 - boughtToday / all,
    noneThen: none / all,
  };
}

/**
 * What stops a buyer who takes no plan. If they could pay for one of the plans, it is whatever that plan
 * lacks. If they can't pay for any, it is the price.
 */
function reasonFor(b: Buyers, offers: Offer[], i: number, stop: number, features: PackFeature[]): string {
  const limit = b.expensive[i] + stop * (b.tooExpensive[i] - b.expensive[i]);
  let near: Offer | null = null;
  let left = 0;
  for (const o of offers) {
    const v = limit * o.worth[i] - o.price;
    if (v >= 0 && (near === null || v > left)) {
      near = o;
      left = v;
    }
  }
  if (!near) return 'price|';
  const gap = (b.must[i] & ~near.mask) >>> 0;
  if (gap) return `must|${features[features.findIndex((_, j) => gap & (1 << j))]?.id ?? ''}`;
  return b.seats[i] > near.seatLimit ? 'seats|' : 'doubt|';
}

// ---- One price at a time ------------------------------------------------------------------------

export interface SweepPoint extends Span {
  price: number;
  /** Share of buyers who buy any plan at this price. */
  buy: number;
}

export interface Sweep {
  points: SweepPoint[];
  /** Prices whose middle result is close to the best one. */
  strongest: [number, number] | null;
}

/** Revenue compared with today at a run of prices for one plan, with the other plans left as they are. */
export function sweepPrice(responses: VWResponse[], pack: Pack, plans: Plan[], planId: string, prices: number[]): Sweep {
  const b = buyersOf(responses, pack);
  const fit = fitToday(responses, pack)?.worth ?? {};
  const perSeat = !!pack.market.perSeat;
  const today = makeOffers(b, pack.today, pack, fit);
  const offers = makeOffers(b, plans, pack, fit);
  const at = offers.findIndex((o) => o.id === planId);
  const { stop, times } = drawsFor(b.n);
  const totals = (o: Offer[]) => {
    const pay = Array.from({ length: STOPS }, (_, k) => {
      const pick = choose(b, o, stopAt(k));
      const v = new Float64Array(b.n);
      let bought = 0;
      for (let i = 0; i < b.n; i++) {
        v[i] = b.weight[i] * pays(b, o, pick[i], i, perSeat);
        if (pick[i] >= 0) bought += b.weight[i];
      }
      return { v, bought };
    });
    const sums = new Float64Array(REPEATS);
    for (let r = 0; r < REPEATS; r++) {
      const { v } = pay[stop[r]];
      let s = 0;
      for (let i = 0; i < b.n; i++) s += times[r * b.n + i] * v[i];
      sums[r] = s;
    }
    return { sums, buy: pay.reduce((s, p) => s + p.bought, 0) / STOPS / Math.max(1e-9, b.weight.reduce((s, w) => s + w, 0)) };
  };
  const base = totals(today).sums;
  if (at < 0) return { points: [], strongest: null };
  const points = prices.map((price) => {
    const trial = offers.map((o, p) => (p === at ? { ...o, price } : o));
    const t = totals(trial);
    const change: number[] = [];
    for (let r = 0; r < REPEATS; r++) if (base[r] > 0) change.push(t.sums[r] / base[r] - 1);
    return { price, buy: t.buy, ...spanOf(change) };
  });
  const top = Math.max(...points.map((p) => 1 + p.mid));
  const strong = points.filter((p) => 1 + p.mid >= top * 0.98);
  return { points, strongest: top > 0 && strong.length ? [strong[0].price, strong[strong.length - 1].price] : null };
}
