import { describe, expect, it } from 'vitest';
import { nicePrice, startingPrices } from './format';

describe('nicePrice', () => {
  it('picks the nearest price ending in 9', () => {
    expect(nicePrice(75)).toBe(79);
    expect(nicePrice(72)).toBe(69);
    expect(nicePrice(25.5)).toBe(29);
    expect(nicePrice(124)).toBe(129);
    expect(nicePrice(210)).toBe(199);
  });

  it('keeps small prices as whole numbers', () => {
    expect(nicePrice(7.4)).toBe(7);
    expect(nicePrice(0.2)).toBe(1);
  });

  it('never moves a price of $20 or more by over 25%', () => {
    for (let x = 20; x < 5000; x += 1) expect(Math.abs(nicePrice(x) - x) / x).toBeLessThanOrEqual(0.25);
  });
});

describe('startingPrices', () => {
  it('follows the sample study: accepted $51 to $105, fewest objections $75', () => {
    expect(startingPrices(51, 75, 105)).toEqual([29, 79, 199]);
  });

  it('keeps the middle plan inside the accepted range', () => {
    expect(startingPrices(51, 54, 57)[1]).toBe(54);
    for (let low = 5; low < 400; low += 7) {
      const [entry, middle, top] = startingPrices(low, low * 1.1, low * 1.2);
      expect(middle).toBeGreaterThanOrEqual(low);
      expect(middle).toBeLessThanOrEqual(Math.ceil(low * 1.2));
      expect(entry).toBeLessThan(middle);
      expect(top).toBeGreaterThan(middle);
    }
  });
});
