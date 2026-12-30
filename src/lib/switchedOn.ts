import { NEEDS, useStep } from './abilities';
import { usePayments } from './payments';

/** What works right now. Texts about plans, help and privacy follow it, so the site never promises more than that. */
export interface SwitchedOn {
  sharing: boolean;
  teams: boolean;
  /** Something can be bought. */
  payments: boolean;
  /** Known for sure that nothing can be bought yet. False until the server answered once, so no wrong notice flashes by. */
  notYet: boolean;
  /** Daily totals are counted. */
  counts: boolean;
}

export function useSwitchedOn(): SwitchedOn {
  const step = useStep();
  const payments = usePayments((s) => s.open);
  const notYet = usePayments((s) => s.asked && !s.open);
  return { sharing: step >= NEEDS.sharing, teams: step >= NEEDS.teams, payments, notYet, counts: step >= NEEDS.counts };
}
