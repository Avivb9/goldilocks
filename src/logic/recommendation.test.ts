import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { projectStages } from './project';
import { MAX_SPLIT_WEEKS, plain, reactionAt, recommend, recommendationToMarkdown, sampleSizePerArm, startPriceSpread, type Recommendation } from './recommendation';
import type { Study, VWResponse } from './types';
import { computeTrimmed, MIN_ANSWERS } from './vanWestendorp';

const sample = seedStudies(0)[0];
const own = (patch: Partial<Study> = {}): Study => ({ ...sample, sample: false, product: 'Acme Pro', rec: undefined, ...patch });
const get = (patch: Partial<Study> = {}) => recommend(own(patch))!;
const allText = (r: Recommendation) => [r.title, plain(r.summary), ...[...r.why, ...r.risks, r.test.intro, ...r.test.steps, ...r.limits].map(plain)].join('\n');

describe('the recommendation', () => {
  it('recommends the start price, inside the accepted range', () => {
    const r = get();
    const vw = computeTrimmed(sample.responses);
    expect(r.price).toBe(Math.round(vw.opp!));
    expect(r.position).toBe('inside');
    expect(r.ready).toBe(true);
    expect(r.title).toBe(`Price Acme Pro at $${r.price} a month`);
  });

  it('waits for enough answers', () => {
    expect(get({ responses: sample.responses.slice(0, MIN_ANSWERS - 1) }).ready).toBe(false);
    expect(get({ responses: sample.responses.slice(0, MIN_ANSWERS) }).ready).toBe(true);
    expect(recommend(own({ responses: [] }))).toBeNull();
  });

  it('counts the shares from the answers themselves', () => {
    const rs = [10, 20, 30, 40].map((x, i): VWResponse => ({ id: `${i}`, segment: 'mid', tooCheap: x, cheap: x + 5, expensive: x + 30, tooExpensive: x + 40, submittedAt: '', source: 'import' }));
    // At 55: nobody finds it too cheap; the first buyer (50) finds it too expensive.
    expect(reactionAt(rs, 55)).toEqual({ tooCheap: 0, tooExpensive: 0.25, accept: 0.75 });
    // At 25: 30 and 40 find it too cheap; nobody finds it too expensive.
    expect(reactionAt(rs, 25)).toEqual({ tooCheap: 0.5, tooExpensive: 0, accept: 0.5 });
  });

  it('does not say buyers will be lost when nobody objects', () => {
    const answers = (cheap: number[], dear: number[]) =>
      cheap.map((c, i): VWResponse => ({ id: `${i}`, segment: 'mid', tooCheap: c, cheap: c + 10, expensive: dear[i] - 10, tooExpensive: dear[i], submittedAt: '', source: 'import' }));
    const n = MIN_ANSWERS;
    const line = (rs: VWResponse[], price: number) => plain(get({ responses: rs, rec: { price } }).risks.find((l) => plain(l).includes('too cheap to trust'))!);
    const calm = answers(Array.from({ length: n }, (_, i) => 20 + (i % 10)), Array.from({ length: n }, (_, i) => 90 + (i % 10)));
    expect(line(calm, 60)).toMatch(/^0% of buyers .* 0% call it too cheap to trust\. That is rare/);
    expect(line(calm, 95)).toContain('You will lose some of them.');
    const torn = answers(Array.from({ length: n }, (_, i) => 20 + i), Array.from({ length: n }, (_, i) => 45 + i));
    expect(line(torn, 45)).toContain('You will lose some of both.');
  });

  it('never mentions a simulated market, revenue totals or our example company', () => {
    const text = allText(get({ rec: { currentPrice: 59 } }));
    expect(text).not.toMatch(/simulat|MRR|Tidepool|market model|scenario/i);
  });

  it('says it is sample data when it is', () => {
    expect(recommendationToMarkdown(recommend(sample)!)).toMatch(/Sample data, simulated answers/);
    expect(recommendationToMarkdown(get())).not.toMatch(/Sample data/);
  });

  it('gives every number a source, and labels what is measured, estimated, entered or assumed', () => {
    const r = get({ rec: { currentPrice: 59 } });
    const kind = (key: string) => r.facts.find((f) => f.key === key)?.kind;
    for (const f of r.facts) {
      expect(f.source.length).toBeGreaterThan(20);
      expect(Number.isFinite(f.value)).toBe(true);
    }
    expect(kind('range.low')).toBe('measured');
    expect(kind('accept')).toBe('measured');
    expect(kind('spread.low')).toBe('estimated');
    expect(kind('currentPrice')).toBe('entered');
    expect(kind('test.buyers')).toBe('assumed');
    expect(get({ rec: { buyers: 90 } }).facts.find((f) => f.key === 'test.buyers')?.kind).toBe('entered');
  });

  it('works out how many customers a higher price can lose', () => {
    const r = get({ rec: { currentPrice: 60, price: 80 } });
    expect(r.facts.find((f) => f.key === 'breakEven')?.display).toBe('25%');
    const down = get({ rec: { currentPrice: 100, price: 80 } });
    expect(down.facts.find((f) => f.key === 'breakEven')?.display).toBe('25%');
    expect(allText(down)).toMatch(/25% more new customers/);
  });

  it('warns when a chosen price leaves the accepted range', () => {
    expect(get({ rec: { price: 400 } }).position).toBe('above');
    expect(allText(get({ rec: { price: 400 } }))).toMatch(/above .* the top of the range/);
    expect(allText(get({ rec: { price: 5 } }))).toMatch(/below .* the bottom of the range/);
    expect(get({ rec: { price: 400 } }).priceFact.kind).toBe('entered');
  });

  it('supports keeping a price that is already right', () => {
    const price = get().price;
    const r = get({ rec: { currentPrice: price } });
    expect(r.title).toMatch(/^Keep /);
    expect(allText(r)).toMatch(/supports? keeping it/);
    expect(r.test.steps.length).toBeGreaterThan(2);
  });
});

describe('the wording', () => {
  it('is readable for every sample project and input', () => {
    for (const s of seedStudies(0))
      for (const rec of [{}, { currentPrice: 59 }, { currentPrice: 120, price: 40 }, { price: 300, buyers: 9000, buyRate: 0.9 }, { currentPrice: 1, buyers: 1, buyRate: 0.01 }]) {
        const r = recommend(s, rec);
        if (!r) continue;
        const text = recommendationToMarkdown(r, 'My note.');
        expect(text).not.toMatch(/NaN|undefined|Infinity|\bnull\b/);
        expect(text).not.toMatch(/\bPMC\b|\bOPP\b|elasticity|\bWTP\b/);
        expect(text).not.toMatch(/ {2,}\S|[^.]\.\.[^.]|\s\.\s|\b1 weeks|\b1 answers/);
      }
  });

  it('speaks the currency and billing period of the survey', () => {
    const text = allText(get({ currency: 'EUR', billing: 'annual' }));
    expect(text).toMatch(/€\d+ a year/);
    expect(text).not.toMatch(/\$|a month at/);
  });
});

describe('prices with cents', () => {
  // The same answers for a product that costs a tenth as much, and more.
  const cheap = sample.responses.map((r) => ({ ...r, tooCheap: r.tooCheap / 15, cheap: r.cheap / 15, expensive: r.expensive / 15, tooExpensive: r.tooExpensive / 15 }));

  it('names the same price in the title, the text and the stage of a cheap product', () => {
    const study = own({ responses: cheap });
    const r = recommend(study)!;
    expect(r.price).toBeLessThan(10);
    expect(r.price).toBe(Number(r.price.toFixed(2)));
    expect(r.title).toContain(`$${r.price}`);
    expect(projectStages(study).find((s) => s.id === 'recommendation')!.note).toContain(`$${r.price}`);
  });

  it('writes a typed price with its cents', () => {
    const r = get({ rec: { price: 62.5, currentPrice: 49.99 } });
    expect(r.title).toContain('$62.50');
    expect(allText(r)).toContain('$49.99');
    expect(allText(r)).not.toMatch(/\$(63|50)\b/);
  });
});

describe('the price test', () => {
  it('splits buyers when there are enough of them, and switches when there are not', () => {
    const big = get({ rec: { currentPrice: 59, buyers: 5000 } });
    expect(big.test.mode).toBe('split');
    expect(big.facts.find((f) => f.key === 'test.weeks')!.value).toBeLessThanOrEqual(MAX_SPLIT_WEEKS);
    const small = get({ rec: { currentPrice: 59, buyers: 60 } });
    expect(small.test.mode).toBe('switch');
    expect(plain(small.test.intro)).toMatch(/too long/);
  });

  it('keeps the decimals of a share that was typed in', () => {
    const { test } = get({ rec: { currentPrice: 60, price: 80, buyers: 300, buyRate: 0.025 } });
    const all = [plain(test.intro), ...test.steps.map(plain), ...test.facts.map((f) => `${f.display} ${f.source}`)].join(' ');
    expect(test.facts.find((f) => f.key === 'test.buyRate')?.display).toBe('2.5%');
    expect(all).not.toMatch(/\b3%/);
  });

  it('asks for the share that breaks even', () => {
    const r = get({ rec: { currentPrice: 60, price: 80, buyers: 5000, buyRate: 0.2 } });
    expect(r.facts.find((f) => f.key === 'test.pass')!.value).toBeCloseTo(0.15, 5);
    expect(r.facts.find((f) => f.key === 'test.perArm')!.value).toBe(sampleSizePerArm(0.2, 0.15));
    const down = get({ rec: { currentPrice: 80, price: 60, buyers: 60, buyRate: 0.2 } });
    expect(down.test.mode).toBe('switch');
    // A lower price has to win more customers to earn the same.
    expect(down.facts.find((f) => f.key === 'test.pass')!.value).toBeCloseTo(0.2667, 3);
  });

  it('works without a price today', () => {
    const r = get();
    expect(r.facts.some((f) => f.key === 'currentPrice')).toBe(false);
    expect(r.facts.find((f) => f.key === 'test.other')!.value).toBeGreaterThan(r.price);
    // The first step sells at the price it recommends, never at the one it only wants to try.
    expect(plain(r.test.steps[0])).toContain(`Start selling at ${r.priceFact.display}`);
    const busy = get({ rec: { buyers: 9000 } });
    expect(busy.test.mode).toBe('split');
  });
});

describe('how far the price could move', () => {
  it('gives the same answer every time, and gets narrower with more answers', () => {
    const rs = sample.responses;
    expect(startPriceSpread(rs, 'a')).toEqual(startPriceSpread(rs, 'a'));
    const width = (x: [number, number] | null) => x![1] - x![0];
    expect(width(startPriceSpread(rs, 'a'))).toBeLessThan(width(startPriceSpread(rs.slice(0, 40), 'a')));
  });
});
