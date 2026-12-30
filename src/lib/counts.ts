import type { Study } from '../logic/types';
import { databaseStep, NEEDS } from './abilities';
import { rpc } from './cloud';

/**
 * Daily totals, to see where people get stuck between a first survey and a decision. Only the name of the step
 * is sent: no account, no project, no address.
 */
type Step = 'survey_created' | 'survey_launched' | 'csv_imported' | 'recommendation_viewed';

const KEY = 'goldilocks-counted';

function first(mark: string): boolean {
  try {
    const seen = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
    if (seen.includes(mark)) return false;
    localStorage.setItem(KEY, JSON.stringify([...seen, mark].slice(-400)));
    return true;
  } catch {
    return false;
  }
}

/** Counts a step once for each project. The example and other people's projects never count. */
export async function count(step: Step, study: Pick<Study, 'id' | 'sample' | 'team'>): Promise<void> {
  if (study.sample || study.team?.role === 'member') return;
  if ((await databaseStep()) < NEEDS.counts || !first(`${step} ${study.id}`)) return;
  await rpc('saas_gl_count', { p_event: step }).catch(() => undefined);
}
