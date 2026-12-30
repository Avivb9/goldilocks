import { money, num, roundPrice, share, shareToReach, timeText, typedPrice } from './format';
import { hashString, mulberry32 } from './rng';
import { SEGMENT_LABEL, SEGMENTS, type RecommendationInputs, type Segment, type Study, type VWResponse } from './types';
import { accepts, computeTrimmed, computeVW, curvesAt, filterSegment, hasEnough, MIN_ANSWERS, quantile, trimOutliers, type VWResult } from './vanWestendorp';

/**
 * Where a number comes from.
 * measured: counted from the answers. estimated: calculated from them. entered: typed in by the person.
 * assumed: a starting value nobody has confirmed.
 */
export type FactKind = 'measured' | 'estimated' | 'entered' | 'assumed';

export const FACT_LABEL: Record<FactKind, string> = { measured: 'Measured', estimated: 'Estimated', entered: 'Typed in', assumed: 'Assumed' };

export interface Fact {
  key: string;
  /** What the number is, in a few words. */
  label: string;
  value: number;
  display: string;
  kind: FactKind;
  /** One or two sentences on how it was worked out. */
  source: string;
}

/** A sentence made of plain text and numbers that can each be traced. */
export type Line = (string | Fact)[];

export interface TestInputs {
  /** People who reach the point of buying in a month: trials, demos or sales calls. */
  buyers: number;
  /** Share of them who become customers today, 0 to 1. */
  buyRate: number;
}

export const DEFAULT_TEST: TestInputs = { buyers: 200, buyRate: 0.2 };
/** Past this, a split test ties up a price for too long to be worth running. */
export const MAX_SPLIT_WEEKS = 12;
const WEEKS_A_MONTH = 52 / 12;
const REPEATS = 200;

/** Two-proportion z-test sample size per arm (alpha 0.05 two-sided, power 0.80). */
export function sampleSizePerArm(p1: number, p2: number): number {
  const z = 1.96 + 0.8416;
  const diff = Math.abs(p1 - p2);
  if (diff < 1e-6) return Infinity;
  return Math.ceil((z * z * (p1 * (1 - p1) + p2 * (1 - p2))) / (diff * diff));
}

function curveArrays(rs: VWResponse[]) {
  const s = (k: 'tooCheap' | 'cheap' | 'expensive' | 'tooExpensive') => rs.map((r) => r[k]).sort((a, b) => a - b);
  return { tc: s('tooCheap'), c: s('cheap'), e: s('expensive'), te: s('tooExpensive') };
}

/** Share of buyers who find a price too cheap to trust, fine, or too expensive to consider. */
export function reactionAt(responses: VWResponse[], price: number): { tooCheap: number; accept: number; tooExpensive: number } {
  if (!responses.length) return { tooCheap: 0, accept: 0, tooExpensive: 0 };
  const p = curvesAt(curveArrays(responses), price);
  return { tooCheap: p.tooCheap, tooExpensive: p.tooExpensive, accept: accepts(p) };
}

/**
 * How far the start price could move if a different set of similar buyers had answered.
 * Redraws the answers many times and takes the middle 90% of the results. Same answers, same result.
 */
export function startPriceSpread(responses: VWResponse[], seed = 'spread', repeats = REPEATS): [number, number] | null {
  if (responses.length < 2) return null;
  const rng = mulberry32(hashString(`${seed}-${responses.length}`));
  const found: number[] = [];
  for (let i = 0; i < repeats; i++) {
    const draw = Array.from({ length: responses.length }, () => responses[Math.floor(rng() * responses.length)]);
    const { opp } = computeVW(draw, 90);
    if (opp !== null) found.push(opp);
  }
  if (found.length < repeats / 2) return null;
  found.sort((a, b) => a - b);
  return [quantile(found, 0.05), quantile(found, 0.95)];
}

// Redrawing takes a moment, and the answers rarely change while someone works on the page.
const spreads = new WeakMap<VWResponse[], Map<boolean, [number, number] | null>>();
function spreadOf(study: Study, kept: VWResponse[], trim: boolean): [number, number] | null {
  const known = spreads.get(study.responses) ?? new Map<boolean, [number, number] | null>();
  spreads.set(study.responses, known);
  if (!known.has(trim)) known.set(trim, startPriceSpread(kept, study.id));
  return known.get(trim)!;
}

export interface TestPlan {
  /** split: half see each price. switch: everyone new sees the new price for a fixed time. */
  mode: 'split' | 'switch';
  /** Why this kind of test. */
  intro: Line;
  steps: Line[];
  facts: Fact[];
}

export interface Recommendation {
  ready: boolean;
  title: string;
  price: number;
  /** True when the person picked the price themselves. */
  custom: boolean;
  /** Where the price sits against the accepted range. */
  position: 'below' | 'inside' | 'above';
  range: [number, number];
  vw: VWResult;
  answers: number;
  sample: boolean;
  /** Company sizes with enough answers for a range of their own. */
  segments: { label: string; low: number; high: number; best: number }[];
  priceFact: Fact;
  summary: Line;
  why: Line[];
  risks: Line[];
  test: TestPlan;
  /** What this can't tell you. */
  limits: Line[];
  facts: Fact[];
  /** Set when a saved option is recommended, not only one price. */
  option?: { name: string; before: string; plans: OptionPlan[] };
}

export interface OptionPlan {
  name: string;
  /** Null for a plan that is not sold today. */
  before: string | null;
  /** Null for a plan that goes away. */
  after: string | null;
  notes: string[];
}

export const plain = (l: Line) => l.map((x) => (typeof x === 'string' ? x : x.display)).join('');
export const factsIn = (lines: Line[]) => lines.flat().filter((x): x is Fact => typeof x !== 'string');
const pc = (v: number) => `${Math.round(v * 100)}%`;
/** A change in percent. A very small one keeps a decimal, so it never reads as no change. */
const step = (v: number) => (v < 0.02 ? share(v) : pc(v));
/** "a", "a and b", "a, b and c" */
export const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * The recommendation for a project, worked out from its own survey answers and nothing else.
 * Returns null when there is no clear range yet. `ready` is false below the answer minimum.
 */
export function recommend(study: Study, inputs: RecommendationInputs = study.rec ?? {}, trim = true): Recommendation | null {
  const { kept } = trim ? trimOutliers(study.responses) : { kept: study.responses };
  const vw = computeVW(kept, undefined, study.responses.length);
  if (vw.pmc === null || vw.pme === null || vw.opp === null) return null;

  const c = study.currency;
  const per = study.billing === 'annual' ? 'a year' : 'a month';
  const m = (v: number) => typedPrice(v, c);
  const best = roundPrice(vw.opp);
  const price = inputs.price && inputs.price > 0 ? inputs.price : best;
  const custom = price !== best;
  const answers = study.responses.length;
  const from = `Counted from ${num(vw.n)} ${study.sample ? 'simulated ' : ''}answers${answers > vw.n ? `, after leaving out ${num(answers - vw.n)} extreme ${answers - vw.n === 1 ? 'one' : 'ones'}` : ''}.`;
  const fact = (key: string, label: string, value: number, display: string, kind: FactKind, source: string): Fact => ({ key, label, value, display, kind, source });

  const low = fact('range.low', 'Bottom of the accepted range', vw.pmc, money(vw.pmc, c), 'measured', `Below this, more buyers call the price too cheap than say it is not cheap. ${from}`);
  const high = fact('range.high', 'Top of the accepted range', vw.pme, money(vw.pme, c), 'measured', `Above this, more buyers call the price too expensive than say it is not expensive. ${from}`);
  const count = fact('answers', 'Answers', answers, num(answers), 'measured', study.sample ? 'Simulated answers for an invented company.' : 'Answers in this project, from your survey link and any file you imported.');
  const priceFact = custom
    ? fact('price', 'Recommended price', price, m(price), 'entered', `Chosen by hand. The answers point to ${m(best)}, where about as many buyers say too cheap as too expensive.`)
    : fact('price', 'Recommended price', price, m(price), 'measured', `The price where as many buyers say too cheap as say too expensive, to the nearest ${best < 10 ? 'cent' : 'whole price'}. ${from}`);

  const react = reactionAt(kept, price);
  const accept = fact('accept', `Buyers fine with ${m(price)}`, react.accept, pc(react.accept), 'measured', `Buyers who call ${m(price)} neither too cheap nor too expensive. ${from}`);
  const over = fact('tooExpensive', `Call ${m(price)} too expensive`, react.tooExpensive, pc(react.tooExpensive), 'measured', `Buyers whose “too expensive” price is ${m(price)} or lower. ${from}`);
  const under = fact('tooCheap', `Call ${m(price)} too cheap`, react.tooCheap, pc(react.tooCheap), 'measured', `Buyers whose “too cheap to trust” price is ${m(price)} or higher. ${from}`);
  const position = price < vw.pmc ? 'below' : price > vw.pme ? 'above' : 'inside';

  const why: Line[] = [
    position !== 'inside'
      ? [priceFact, ` is ${position} the range buyers accept. The answers point to ${m(best)}.`]
      : custom
        ? [priceFact, ` is inside the range buyers accept. The answers point to ${m(best)}.`]
        : [priceFact, ' is the middle ground: about as many buyers call it too cheap as too expensive.'],
    ['At ', priceFact, ', ', accept, ' of buyers find the price fine: not too cheap to trust and not too expensive to consider.'],
  ];
  const current = inputs.currentPrice && inputs.currentPrice > 0 ? inputs.currentPrice : null;
  const now = current ? fact('currentPrice', 'Price today', current, m(current), 'entered', 'The price charged today, typed in by hand.') : null;
  if (now && current) {
    if (current === price) why.push(['You already charge ', now, '. The answers support keeping it.']);
    else {
      const was = reactionAt(kept, current);
      const change = fact('change', 'Price change', price / current - 1, `${step(Math.abs(price / current - 1))} ${price > current ? 'higher' : 'lower'}`, 'estimated', `${m(price)} compared with ${m(current)}.`);
      const wasFine = fact('acceptNow', `Buyers fine with ${m(current)}`, was.accept, pc(was.accept), 'measured', `Buyers who call ${m(current)} neither too cheap nor too expensive. ${from}`);
      why.push(['You charge ', now, ' today, which ', wasFine, ' of buyers find fine. The new price is ', change, '.']);
    }
  }

  const bySegment = SEGMENTS.map((s) => ({ s, rs: filterSegment(study.responses, s) })).map((x) => ({ ...x, r: computeTrimmed(x.rs) }));
  const clear = bySegment.filter((x) => hasEnough(x.r) && x.r.pmc !== null && x.r.pme !== null && x.r.opp !== null);
  const segFact = (s: Segment, k: 'opp' | 'pme' | 'pmc', v: number) => {
    const what = { opp: 'Start price', pme: 'Top of the range', pmc: 'Bottom of the range' }[k];
    return fact(`segment.${s}.${k}`, `${what}, ${SEGMENT_LABEL[s]}`, v, money(v, c), 'measured', `Counted from ${num(filterSegment(study.responses, s).length)} ${SEGMENT_LABEL[s]} answers only.`);
  };
  const priciest = [...clear].sort((a, b) => b.r.opp! - a.r.opp!);
  if (priciest.length > 1 && priciest[0].r.opp! / priciest[priciest.length - 1].r.opp! > 1.15) {
    const line: Line = ['Company size matters. The answers point to '];
    priciest.forEach((x, i) => line.push(segFact(x.s, 'opp', x.r.opp!), ` for ${SEGMENT_LABEL[x.s]}${i === priciest.length - 1 ? '.' : i === priciest.length - 2 ? ' and ' : ', '}`));
    why.push(line);
  }

  const risks: Line[] = [];
  if (position === 'above') risks.push([priceFact, ' is above ', high, ', the top of the range buyers accept. Expect more of them to walk away.']);
  if (position === 'below') risks.push([priceFact, ' is below ', low, ', the bottom of the range buyers accept. Some will doubt the quality.']);
  const lost = [over, under].filter((f) => f.display !== '0%').length;
  risks.push([over, ' of buyers call ', priceFact, ' too expensive, and ', under, ` call it too cheap to trust. ${lost === 2 ? 'You will lose some of both.' : lost === 1 ? 'You will lose some of them.' : 'That is rare, so check that the answers come from people who really buy this.'}`]);
  for (const x of clear) {
    if (price > x.r.pme!) risks.push([`${SEGMENT_LABEL[x.s]} buyers accept `, segFact(x.s, 'pme', x.r.pme!), ' at most. ', priceFact, ' is too much for many of them.']);
  }
  const spread = custom ? null : spreadOf(study, kept, trim);
  if (spread && roundPrice(spread[0]) < roundPrice(spread[1])) {
    const why2 = `Goldilocks redrew the ${num(vw.n)} answers ${num(REPEATS)} times and took the middle 90% of the results. More answers make this narrower.`;
    risks.push([
      'Ask a different ',
      count,
      ' buyers and the best price could land between ',
      fact('spread.low', 'Lowest likely best price', spread[0], m(roundPrice(spread[0])), 'estimated', why2),
      ' and ',
      fact('spread.high', 'Highest likely best price', spread[1], m(roundPrice(spread[1])), 'estimated', why2),
      '.',
    ]);
  }
  if (now && current && price > current) {
    const lose = 1 - current / price;
    const lost = fact('breakEven', 'New customers you can lose', lose, step(lose), 'estimated', `${m(current)} divided by ${m(price)}. Fewer customers paying more brings in the same money at that point.`);
    risks.push(['You can lose up to ', lost, ' of new customers before the higher price earns you less.']);
  }
  if (now && current && price < current) {
    const need = current / price - 1;
    const more = fact('breakEven', 'Extra new customers you need', need, step(need), 'estimated', `${m(current)} divided by ${m(price)}. That many more customers paying less brings in the same money.`);
    risks.push(['You need ', more, ' more new customers for the lower price to earn the same.']);
  }

  const ready = hasEnough(vw);
  const test = testPlan({ price, priceFact, vw, inputs, now, m, fact });
  const thin = bySegment.filter((x) => x.rs.length > 0 && !hasEnough(x.r));
  const limits: Line[] = [
    ['People said what they think of a price. Nobody has paid it yet, so test it before you roll it out.'],
    [`The answers speak for the ${num(answers)} people who answered. If they are not the kind of people you sell to, do not use this price.`],
  ];
  if (thin.length)
    limits.push([`There are too few answers to price these sizes on their own: ${list(thin.map((x) => `${SEGMENT_LABEL[x.s]} (${num(x.rs.length)} of ${MIN_ANSWERS})`))}.`]);

  const summary: Line = ['Buyers accept ', low, ' to ', high, ` ${per}, based on `, count, study.sample ? ' simulated answers.' : ' answers.'];
  const seen = new Map<string, Fact>();
  for (const f of [priceFact, ...factsIn([summary, ...why, ...risks, test.intro, ...test.steps, ...limits]), ...test.facts]) seen.set(f.key, f);
  const verb = current === price ? 'Keep' : 'Price';
  return {
    ready,
    title: `${verb} ${study.product.trim() || study.name} at ${m(price)} ${per}`,
    price,
    custom,
    position,
    range: [vw.pmc, vw.pme],
    vw,
    answers,
    sample: !!study.sample,
    segments: clear.map((x) => ({ label: SEGMENT_LABEL[x.s], low: x.r.pmc!, high: x.r.pme!, best: x.r.opp! })),
    priceFact,
    summary,
    why,
    risks,
    test,
    limits,
    facts: [...seen.values()],
  };
}

function testPlan(x: {
  price: number;
  priceFact: Fact;
  vw: VWResult;
  inputs: RecommendationInputs;
  now: Fact | null;
  m: (v: number) => string;
  fact: (key: string, label: string, value: number, display: string, kind: FactKind, source: string) => Fact;
}): TestPlan {
  const { price, priceFact, vw, inputs, now, m, fact } = x;
  const buyers = inputs.buyers ?? DEFAULT_TEST.buyers;
  const buyRate = inputs.buyRate ?? DEFAULT_TEST.buyRate;
  const buyersFact = fact('test.buyers', 'New buyers a month', buyers, num(buyers), inputs.buyers === undefined ? 'assumed' : 'entered', inputs.buyers === undefined ? 'A starting value. The real one is how many people start a trial, book a demo or ask for a quote in a month.' : 'New buyers in a month, typed in by hand.');
  const rateFact = fact('test.buyRate', 'Share who become customers', buyRate, share(buyRate), inputs.buyRate === undefined ? 'assumed' : 'entered', inputs.buyRate === undefined ? 'A starting value. The real one is the share of new buyers who become customers today.' : 'The share of new buyers who become customers, typed in by hand.');

  // Nothing to compare with yet: the other price sits between the start price and the top of the range.
  const same = now !== null && now.value === price;
  const halfway = roundPrice((price + Math.max(vw.pme ?? price, price * 1.2)) / 2);
  const other = now && !same ? now : fact('test.other', 'Price to test against', halfway, m(halfway), 'estimated', `Halfway between ${m(price)} and the top of the accepted range, so you learn whether you are charging too little.`);
  const higher = Math.max(price, other.value);
  const lower = Math.min(price, other.value);
  // The higher price wins as long as it keeps this share of customers.
  const keep = lower / higher;
  const needed = buyRate * keep;
  const needFact = fact('test.pass', 'Share who must still buy', needed, shareToReach(needed, buyRate), 'estimated', `${share(buyRate)} times ${m(lower)} divided by ${m(higher)}. Above this share, ${m(higher)} earns more.`);
  const perArm = sampleSizePerArm(buyRate, needed);
  const weeks = Math.ceil((perArm * 2) / (Math.max(1, buyers) / WEEKS_A_MONTH));
  const armFact = fact('test.perArm', 'Buyers needed for each price', perArm, num(perArm), 'estimated', `Enough to tell ${share(buyRate)} from ${shareToReach(needed, buyRate)} with 95% confidence and an 80% chance of seeing a real difference.`);
  const weeksFact = fact('test.weeks', 'Length of the test', weeks, timeText(weeks), 'estimated', `${num(perArm * 2)} buyers at ${num(buyers)} a month.`);
  const highFact = higher === price ? priceFact : other;
  const lowFact = higher === price ? other : priceFact;
  const facts = [buyersFact, rateFact, needFact, armFact, weeksFact];

  if (weeks <= MAX_SPLIT_WEEKS)
    return {
      mode: 'split',
      facts,
      intro: ['With ', buyersFact, ' new buyers a month you can compare two prices side by side in ', weeksFact, '.'],
      steps: [
        ['Show half of your new buyers ', highFact, ' and the other half ', lowFact, '. Leave current customers alone.'],
        ['Keep going until about ', armFact, ' buyers have seen each price.'],
        ['Go with ', highFact, ' if at least ', needFact, ' of the buyers who see it become customers. If fewer do, ', lowFact, ' earns more.'],
      ],
    };
  const intro: Line = ['Comparing two prices side by side would take ', weeksFact, ' with ', buyersFact, ' new buyers a month. That is too long, so try one price at a time.'];
  const ask: Line = ['Ask everyone who says no for their reason. With few buyers, ten honest answers tell you more than the percentage.'];
  if (!now || same)
    return {
      mode: 'switch',
      facts: [buyersFact, rateFact, needFact, armFact, weeksFact],
      intro,
      steps: [
        [same ? 'Keep selling at ' : 'Start selling at ', priceFact, ' and count, for eight weeks, how many new buyers become customers. This plan assumes ', rateFact, '.'],
        ['Then show new buyers ', other, ' for eight weeks, to learn whether you are charging too little.'],
        ['Keep ', other, ' if at least ', needFact, ' of them still become customers. Go back to ', priceFact, ' if fewer do.'],
        ask,
      ],
    };
  const switchTo = priceFact;
  const switchFrom = now;
  const up = switchTo.value > switchFrom.value;
  const more = Math.min(1, buyRate * (switchFrom.value / switchTo.value));
  const bar = up ? needFact : fact('test.pass', 'Share who must buy', more, shareToReach(more, buyRate), 'estimated', `${share(buyRate)} times ${m(switchFrom.value)} divided by ${m(switchTo.value)}. Below this share, the lower price earns less.`);
  return {
    mode: 'switch',
    facts: [buyersFact, rateFact, bar, armFact, weeksFact],
    intro,
    steps: [
      ['Show every new buyer ', switchTo, ' for eight weeks. Leave current customers on what they pay.'],
      ['Keep ', switchTo, ' if at least ', bar, ' of new buyers still become customers. Go back to ', switchFrom, ' if fewer do.'],
      ask,
    ],
  };
}

/** The recommendation as text with simple headings, for copying, editing or an email. */
export function recommendationToMarkdown(r: Recommendation, note = '', date = new Date()): string {
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const bullets = (ls: Line[]) => ls.map((l) => `- ${plain(l)}`).join('\n');
  return [
    `# ${r.title}`,
    `_${day}${r.sample ? ' · Sample data, simulated answers' : ''}_`,
    ...(note.trim() ? [note.trim()] : []),
    plain(r.summary),
    ...(r.option
      ? ['## The plans', r.option.plans.map((p) => `- ${p.name}: ${p.after === null ? `no longer sold (was ${p.before})` : p.after}${p.notes.length ? ` (${p.notes.join(', ')})` : ''}`).join('\n')]
      : []),
    r.option ? '## Why these plans' : '## Why this price',
    bullets(r.why),
    '## What could go wrong',
    bullets(r.risks),
    '## How to test it',
    plain(r.test.intro),
    r.test.steps.map((l, i) => `${i + 1}. ${plain(l)}`).join('\n'),
    '## What this can’t tell you',
    bullets(r.limits),
  ].join('\n\n');
}
