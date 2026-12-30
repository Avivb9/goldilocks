import { money, num, pct } from './format';
import { SEGMENT_LABEL, type Currency, type Segment } from './types';
import { hasEnough, MIN_ANSWERS, type VWResult } from './vanWestendorp';

/** Plain-language read of a Van Westendorp result, built only from computed numbers. */
export function vwSummary(params: {
  r: VWResult;
  currency: Currency;
  segment: Segment | 'all';
  trimmed: number;
  product: string;
  bySegment: Partial<Record<Segment, VWResult>>;
  currentPrice?: number;
}): string {
  const { r, currency: c, segment, trimmed, product, bySegment, currentPrice } = params;
  if (!hasEnough(r)) {
    return `There ${r.received === 1 ? 'is 1 answer' : `are ${num(r.received)} answers`} in this view. Goldilocks waits for ${MIN_ANSWERS} before it recommends a price.`;
  }
  if (r.pmc === null || r.pme === null) {
    return 'These answers do not cross at one price, so there is no accepted range to report. Check that the prices are all in the same currency and for the same period.';
  }
  const who = segment === 'all' ? 'Buyers' : `${SEGMENT_LABEL[segment]} buyers`;
  const width = (r.pme - r.pmc) / ((r.pme + r.pmc) / 2);
  const parts: string[] = [];
  parts.push(
    `${who} (n=${num(r.n)}${trimmed ? `, ${num(trimmed)} extreme answer${trimmed === 1 ? '' : 's'} ignored` : ""}) accept ${product} between ${money(r.pmc, c)} and ${money(r.pme, c)}.`,
  );
  if (r.opp !== null && r.ipp !== null) {
    const gap = r.ipp - r.opp;
    parts.push(
      `About as many say too cheap as too expensive at ${money(r.opp, c)}, and ${money(r.ipp, c)} is seen as the normal price.` +
        (Math.abs(gap) / r.ipp < 0.05
          ? ' The two sit close together, so the market has a fairly settled sense of what this is worth.'
          : gap > 0
            ? ` The normal price is ${pct(gap / r.ipp, 0)} higher, so there may be room to price toward ${money(r.ipp, c)}.`
            : ` The normal price is lower, so pricing above ${money(r.ipp, c)} will start to feel expensive to the typical buyer.`),
    );
  }
  parts.push(
    width > 0.6
      ? `The range is wide (${pct(width, 0)} of its midpoint), which can mean that different buyers need different prices.`
      : `The range is fairly narrow (${pct(width, 0)} of its midpoint), so there's less room to maneuver on a single price.`,
  );
  if (currentPrice !== undefined) {
    const where = currentPrice < r.pmc ? 'below the range' : currentPrice > r.pme ? 'above the range' : 'inside the range';
    parts.push(`Today's price of ${money(currentPrice, c)} is ${where}.`);
  }
  if (segment === 'all') {
    const segs = (Object.entries(bySegment) as [Segment, VWResult][]).filter(([, v]) => hasEnough(v) && v.opp !== null);
    if (segs.length >= 2) {
      const lo = segs.reduce((a, b) => (a[1].opp! < b[1].opp! ? a : b));
      const hi = segs.reduce((a, b) => (a[1].opp! > b[1].opp! ? a : b));
      parts.push(
        `For ${SEGMENT_LABEL[hi[0]]} buyers the start price is ${money(hi[1].opp, c)}, against ${money(lo[1].opp, c)} for ${SEGMENT_LABEL[lo[0]]}. A ${pct(hi[1].opp! / lo[1].opp! - 1, 0)} gap can be a case for separate plans.`,
      );
    }
  }
  return parts.join(' ');
}
