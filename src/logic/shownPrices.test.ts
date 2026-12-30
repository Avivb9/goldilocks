import { describe, expect, it } from 'vitest';
import { seedStudies } from '../data/seed';
import { reactionAt } from './recommendation';
import { accepts, computeTrimmed, computeVW, steadyRange, trimOutliers } from './vanWestendorp';

const { responses } = seedStudies()[0];
const { kept } = trimOutliers(responses);

describe('percentages next to a price', () => {
  it('are the same on the home page, on the charts and in the recommendation', () => {
    const r = computeTrimmed(responses);
    for (let price = 40; price <= 160; price++) {
      const here = r.at(price);
      expect({ tooCheap: here.tooCheap, tooExpensive: here.tooExpensive, accept: accepts(here) }).toEqual(reactionAt(kept, price));
    }
  });

  it('count the people who named exactly that price', () => {
    const r = computeVW([20, 30, 40, 50].map((x, i) => ({ id: `${i}`, segment: 'mid' as const, tooCheap: x, cheap: x + 5, expensive: x + 30, tooExpensive: x + 40, submittedAt: '', source: 'import' as const })));
    expect(r.at(50)).toMatchObject({ tooCheap: 0.25, tooExpensive: 0 });
    expect(r.at(60)).toMatchObject({ tooCheap: 0, tooExpensive: 0.25 });
  });
});

describe('steadyRange', () => {
  it('holds the start price, stays inside the accepted range and keeps acceptance close to its best', () => {
    const r = computeTrimmed(responses);
    const [low, high] = steadyRange(r)!;
    const best = Math.max(...r.points.map(accepts));
    expect(low).toBeGreaterThan(r.pmc!);
    expect(high).toBeLessThan(r.pme!);
    expect(low).toBeLessThan(r.opp!);
    expect(high).toBeGreaterThan(r.opp!);
    for (const p of r.points) if (p.price >= low && p.price <= high) expect(accepts(p)).toBeGreaterThanOrEqual(best - 0.05);
  });

  it('says nothing without a range', () => {
    expect(steadyRange(computeVW([]))).toBeNull();
  });
});
