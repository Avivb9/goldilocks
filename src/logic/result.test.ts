import { describe, expect, it } from 'vitest';
import { defaultQuestions } from '../data/seed';
import { labPrice, sameCurrencyAsLab, studyMoney, studyRange } from './studyPrice';
import type { VWResponse } from './types';
import { computeTrimmed, hasEnough, MIN_ANSWERS } from './vanWestendorp';
import { vwSummary } from './vwSummary';

const answers = (n: number): VWResponse[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `a${i}`, segment: 'mid', tooCheap: 10 + (i % 20), cheap: 31 + (i % 20), expensive: 52 + (i % 20), tooExpensive: 73 + (i % 20), submittedAt: '', source: 'import',
  }));
const extreme: VWResponse = { id: 'far', segment: 'mid', tooCheap: 5000, cheap: 9000, expensive: 15000, tooExpensive: 30000, submittedAt: '', source: 'import' };
const summary = (rs: VWResponse[]) => {
  const r = computeTrimmed(rs);
  return vwSummary({ r, currency: 'USD', segment: 'all', trimmed: r.received - r.n, product: 'the plan', bySegment: {} });
};

describe('the 50-answer floor counts answers received', () => {
  it('still recommends when one of 50 answers is left out as extreme', () => {
    const r = computeTrimmed([...answers(MIN_ANSWERS - 1), extreme]);
    expect(r.received).toBe(MIN_ANSWERS);
    expect(r.n).toBe(MIN_ANSWERS - 1);
    expect(hasEnough(r)).toBe(true);
    expect(summary([...answers(MIN_ANSWERS - 1), extreme])).toMatch(/1 extreme answer ignored/);
  });

  it('gives no price at 49', () => {
    expect(hasEnough(computeTrimmed(answers(49)))).toBe(false);
    expect(summary(answers(49))).toMatch(/49 answers.*waits for 50/);
  });
});

describe('survey questions follow the billing period', () => {
  it('asks for a yearly price on a yearly study', () => {
    const yearly = Object.values(defaultQuestions('annual')).join(' ');
    expect(yearly).toMatch(/annual/);
    expect(yearly).not.toMatch(/month|a annual/);
    expect(Object.values(defaultQuestions('monthly')).join(' ')).toMatch(/month/);
  });
});

describe('study prices next to lab prices', () => {
  it('turns a yearly price into a monthly one and says which it is', () => {
    expect(labPrice({ billing: 'annual' }, 1200)).toBe(100);
    expect(labPrice({ billing: 'monthly' }, 100)).toBe(100);
    expect(labPrice({ billing: 'annual' }, null)).toBeNull();
    expect(studyMoney({ currency: 'USD', billing: 'annual' }, 900)).toBe('$900 a year');
    expect(studyRange({ currency: 'EUR', billing: 'monthly' }, { pmc: 51, pme: 105 })).toBe('€51 to €105');
    expect(sameCurrencyAsLab({ currency: 'EUR' })).toBe(false);
  });
});

