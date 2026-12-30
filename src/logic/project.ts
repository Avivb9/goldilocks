import { money, num, roundPrice, typedPrice } from './format';
import { SEGMENTS, type Memo, type Segment, type SegmentMix, type Study, type VWResponse } from './types';
import { computeTrimmed, hasEnough, MIN_ANSWERS, type VWResult } from './vanWestendorp';

/** The four stages every pricing project goes through, in order. */
export type StageId = 'ask' | 'range' | 'packages' | 'recommendation';

export const STAGES: { id: StageId; label: string }[] = [
  { id: 'ask', label: 'Ask' },
  { id: 'range', label: 'Range' },
  { id: 'packages', label: 'Packages' },
  { id: 'recommendation', label: 'Recommendation' },
];

/** The address of a project before it has been saved. */
export const NEW_PROJECT = '/projects/new/ask';

export const projectHref = (id: string, stage?: StageId) => `/projects/${id}${stage ? `/${stage}` : ''}`;

// Answers are never changed in place, so one list always gives the same result.
const cache = new WeakMap<VWResponse[], VWResult>();
export function rangeOf(study: Pick<Study, 'responses'>): VWResult {
  let r = cache.get(study.responses);
  if (!r) cache.set(study.responses, (r = computeTrimmed(study.responses)));
  return r;
}

export function hasRange(study: Pick<Study, 'responses'>): boolean {
  const r = rangeOf(study);
  return hasEnough(r) && r.pmc !== null && r.pme !== null && r.opp !== null;
}

/** Where a project opens: at the first stage that still needs something. */
export function homeStage(study: Study): StageId {
  if (study.status === 'draft') return 'ask';
  if (study.status === 'fielding' && !hasRange(study)) return 'ask';
  return 'range';
}

/** The saved option the recommendation is about, if one was picked and there is a range to stand on. */
export const chosenOption = (study: Study) => (study.pack?.chosen && hasRange(study) ? study.pack.options.find((o) => o.id === study.pack!.chosen) : undefined);

/** What a project with a range recommends, in a few words: "$66 a month", or the name of a saved option. */
export const recommendedLine = (study: Study) => chosenOption(study)?.name ?? `${typedPrice(study.rec?.price ?? roundPrice(rangeOf(study).opp!), study.currency)} a ${study.billing === 'annual' ? 'year' : 'month'}`;

export interface StageState {
  id: StageId;
  label: string;
  /** Two or three words on where this stage stands. */
  note: string;
  done: boolean;
}

export function projectStages(study: Study | undefined): StageState[] {
  const options = study?.pack?.options.length ?? 0;
  const n = study?.responses.length ?? 0;
  const ready = !!study && hasRange(study);
  const r = study && n ? rangeOf(study) : null;
  const notes: Record<StageId, [string, boolean]> = {
    ask: !study || study.status === 'draft' ? ['Start here', false] : [`${num(n)} ${n === 1 ? 'answer' : 'answers'}${study.status === 'fielding' ? ' so far' : ''}`, n >= MIN_ANSWERS],
    range: ready && r ? [`${money(r.pmc, study.currency)} to ${money(r.pme, study.currency)}`, true] : n >= MIN_ANSWERS ? ['No clear range', false] : [n ? `${n} of ${MIN_ANSWERS} answers` : `Needs ${MIN_ANSWERS} answers`, false],
    packages: options > 0 ? [`${num(options)} saved ${options === 1 ? 'option' : 'options'}`, true] : ['Optional', false],
    recommendation: ready && study ? [recommendedLine(study), true] : ['Needs a range', false],
  };
  return STAGES.map((s) => ({ ...s, note: notes[s.id][0], done: notes[s.id][1] }));
}

/** What a list of projects says about one, in a few words. */
export function projectStatus(study: Study): string {
  const n = study.responses.length;
  if (study.status === 'draft') return 'Survey not sent yet';
  if (hasRange(study)) return study.status === 'fielding' ? `Range ready, ${num(n)} so far` : `Range ready, ${num(n)} answers`;
  if (study.status === 'fielding') return `Collecting, ${num(n)} of ${MIN_ANSWERS} answers`;
  return n >= MIN_ANSWERS ? `${num(n)} answers, no clear range` : `Closed with ${num(n)} ${n === 1 ? 'answer' : 'answers'}`;
}

/** How many answers to hope for from each company size. Whole numbers that always add up to the goal. */
export function hopedFor(target: number, mix: SegmentMix): Record<Segment, number> {
  const sum = SEGMENTS.reduce((s, k) => s + mix[k], 0) || 1;
  const exact = SEGMENTS.map((k) => ({ k, v: (target * mix[k]) / sum }));
  const out = Object.fromEntries(exact.map(({ k, v }) => [k, Math.floor(v)])) as Record<Segment, number>;
  let left = Math.round(target) - SEGMENTS.reduce((s, k) => s + out[k], 0);
  for (const { k } of [...exact].sort((a, b) => (b.v % 1) - (a.v % 1))) if (left-- > 0) out[k]++;
  return out;
}

/** Written versions of a recommendation belong to the project whose answers they were made from. */
export const memosOf = (memos: Memo[], studyId: string) => memos.filter((m) => m.studyId === studyId);

/** Texts whose project was deleted. They are kept, so they need a place to be found. */
export const memosWithoutProject = (memos: Memo[], studies: Study[]) => memos.filter((m) => !studies.some((s) => s.id === m.studyId));
