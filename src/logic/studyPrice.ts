import { money } from './format';
import type { Study } from './types';
import type { VWResult } from './vanWestendorp';

/**
 * The Packaging lab works in dollars a month. A study can be in another currency or priced by the year,
 * so its numbers need this before they sit next to a plan price from the lab.
 */
export function labPrice(study: Pick<Study, 'billing'>, price: number | null): number | null {
  if (price === null) return null;
  return study.billing === 'annual' ? price / 12 : price;
}

/** False when the study is in a currency the lab doesn't use. Goldilocks never converts currencies by itself. */
export function sameCurrencyAsLab(study: Pick<Study, 'currency'>): boolean {
  return study.currency === 'USD';
}

/** A price as the study asked for it, with the period when it isn't monthly: "$900 a year". */
export function studyMoney(study: Pick<Study, 'currency' | 'billing'>, price: number | null): string {
  return money(price, study.currency) + (study.billing === 'annual' && price !== null ? ' a year' : '');
}

/** "$51 to $105", or "$600 to $1,250 a year" for a yearly study. */
export function studyRange(study: Pick<Study, 'currency' | 'billing'>, r: Pick<VWResult, 'pmc' | 'pme'>): string {
  if (r.pmc === null || r.pme === null) return 'not yet defined';
  return `${money(r.pmc, study.currency)} to ${studyMoney(study, r.pme)}`;
}
