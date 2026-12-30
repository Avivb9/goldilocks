import { describe, expect, it } from 'vitest';
import { money, nicePrice, niceTicks, share, shareToReach, startingPrices, typedPrice } from './format';

describe('prices as text', () => {
  it('keeps the cents of a small price and rounds a large one', () => {
    expect([4.983, 8.997, 9.996, 0.5, 74.6, 1204.4].map((v) => money(v))).toEqual(['$4.98', '$9', '$10', '$0.50', '$75', '$1,204']);
    expect(money(null)).toBe('—');
  });

  it('never rounds a price somebody typed', () => {
    expect([12.5, 19.99, 20].map((v) => typedPrice(v))).toEqual(['$12.50', '$19.99', '$20']);
  });

  it('shows a decimal in a share only when there is one', () => {
    expect([0.15, 0.125, 0.1481].map(share)).toEqual(['15%', '12.5%', '14.8%']);
  });
});

describe('shareToReach', () => {
  it('is a whole number, unless that would hide the gap', () => {
    expect(shareToReach(0.1509, 0.2)).toBe('15%');
    expect(shareToReach(0.198, 0.2)).toBe('19.8%');
    expect(shareToReach(0.0214, 0.025)).toBe('2.1%');
  });
});

describe('niceTicks', () => {
  it('uses round steps inside the axis', () => {
    expect(niceTicks(3, 71)).toEqual([20, 40, 60]);
    expect(niceTicks(0, 11)).toEqual([0, 5, 10]);
    expect(niceTicks(0.4, 1.2)).toEqual([0.4, 0.6, 0.8, 1, 1.2]);
    expect(niceTicks(-60, 40, 5).map((t) => t + 0)).toEqual([-60, -40, -20, 0, 20, 40]);
  });
});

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
  it('follows the sample study: accepted $51 to $105, start price $75', () => {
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
