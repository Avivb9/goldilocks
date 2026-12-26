import type { RecommendationView } from '../components/RecommendationDoc';
import { hashString } from './rng';
import { plain, type Line } from './recommendation';

/** What a shared link shows: a copy of the page, made when it was shared. Never the answers themselves. */
export interface SharedPage {
  view: RecommendationView;
  /** The text of every line people can comment on. */
  lines: Record<string, string>;
  /** Changes when anything on the page does. */
  stamp: string;
}

export interface Comment {
  id: number;
  line: string;
  /** What the line said when the comment was written. */
  quote: string;
  name: string;
  body: string;
  byOwner: boolean;
  done: boolean;
  at: string;
}

/** Everything said about one line. */
export interface Thread {
  line: string;
  quote: string;
  comments: Comment[];
  done: boolean;
}

const QUOTE = 600;

/** The lines of the page, by the same ids the page itself uses. */
export function linesOf(r: RecommendationView['r']): Record<string, string> {
  const out: Record<string, string> = { summary: plain(r.summary) };
  const add = (id: string, lines: Line[]) => lines.forEach((l, i) => (out[`${id}.${i}`] = plain(l)));
  add('why', r.why);
  add('risk', r.risks);
  out['test.intro'] = plain(r.test.intro);
  add('test', r.test.steps);
  add('limit', r.limits);
  return out;
}

/** Copies only what the page shows, so nothing else about the project can travel with it. */
export function pageToShare({ r, currency, today, note, from, date, collecting }: RecommendationView): SharedPage {
  const { title, price, range, sample, summary, why, risks, test, limits, facts, segments, answers, option } = r;
  const shown: Omit<RecommendationView, 'date'> = {
    r: { title, price, range, sample, summary, why, risks, test: { mode: test.mode, intro: test.intro, steps: test.steps, facts: [] }, limits, facts, segments, answers, ...(option ? { option } : {}) },
    currency,
    today,
    note,
    from,
    ...(collecting ? { collecting } : {}),
  };
  const text = JSON.stringify(shown);
  return { view: { ...shown, date }, lines: linesOf(r), stamp: `${hashString(text).toString(36)}-${text.length.toString(36)}` };
}

/** Comments about the same line, as it was worded then, belong together. */
export function threadsOf(comments: Comment[]): Thread[] {
  const found = new Map<string, Thread>();
  for (const c of [...comments].sort((a, b) => a.id - b.id)) {
    const key = `${c.line}\n${c.quote}`;
    const t = found.get(key) ?? { line: c.line, quote: c.quote, comments: [], done: true };
    t.comments.push(c);
    t.done = t.done && c.done;
    found.set(key, t);
  }
  return [...found.values()];
}

/** The words of a line without its numbers, which move while answers come in. */
const words = (s: string) => s.replace(/[\d.,%$€£]+/g, '#');

/** Puts each thread under the line it is about, wherever that line is now. The rest are about lines that are gone. */
export function placeThreads(threads: Thread[], lines: Record<string, string>): { at: Record<string, Thread[]>; rest: Thread[] } {
  const at: Record<string, Thread[]> = {};
  const rest: Thread[] = [];
  const ids = Object.keys(lines);
  const now = (id: string) => lines[id]?.slice(0, QUOTE);
  for (const t of threads) {
    const same = [t.line, ...ids].find((id) => now(id) === t.quote) ?? [t.line, ...ids].find((id) => lines[id] !== undefined && words(now(id)) === words(t.quote));
    if (same) (at[same] ??= []).push(t);
    else rest.push(t);
  }
  return { at, rest };
}
