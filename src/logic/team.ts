/**
 * Joins the work of several people in one project. Each browser remembers the last copy it agreed on with the
 * server, so it can tell what this person changed from what the others changed, and keep both.
 */
import type { Memo, Pack, Study, VWResponse } from './types';

/** The parts of a project that everyone in it shares, by name. */
export type Copy = Record<string, unknown>;

type Thing = Record<string, unknown>;
const isThing = (x: unknown): x is Thing => typeof x === 'object' && x !== null && !Array.isArray(x);
const hasIds = (x: unknown): x is (Thing & { id: string })[] => Array.isArray(x) && x.length > 0 && x.every((i) => isThing(i) && typeof i.id === 'string');
const isWords = (x: unknown): x is string[] => Array.isArray(x) && x.every((i) => typeof i === 'string');

/** Equal in content. The order of keys and missing values don't count, because the database keeps neither. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isThing(a) && isThing(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
  return false;
}

/** Answers from the survey link are read by each person's app from the link itself, so they are not part of the copy. */
export const fromLink = (studyId: string, r: Pick<VWResponse, 'id'>) => r.id.startsWith(`${studyId}-r`) && /-r\d+$/.test(r.id);

/** What someone is trying out, or has ticked to compare, is theirs alone until they save it as an option. */
const MINE: (keyof Pack)[] = ['draft', 'opened', 'compare'];

export function sharedCopy(study: Study, memos: Memo[]): Copy {
  const { id, team: _team, updatedAt: _at, sample: _sample, pack, responses, ...rest } = study;
  const plans = pack && Object.fromEntries(Object.entries(pack).filter(([k]) => !MINE.includes(k as keyof Pack)));
  const copy = { ...rest, pack: plans, responses: responses.filter((r) => !fromLink(id, r)), memos: memos.filter((m) => m.studyId === id) };
  // The same form it has after a trip to the server.
  return JSON.parse(JSON.stringify(copy)) as Copy;
}

const idsOf = (x: unknown) => new Set((Array.isArray(x) ? x : []).map((r: { id: string }) => r.id));

/** The parts this person changed since the last agreed copy. null means the part was removed. */
export function changes(agreed: Copy, mine: Copy): Copy {
  const out: Copy = {};
  for (const k of new Set([...Object.keys(agreed), ...Object.keys(mine)])) {
    if (k === 'responses') {
      // Answers are only ever added.
      const known = idsOf(agreed[k]);
      if ([...idsOf(mine[k])].some((id) => !known.has(id))) out[k] = mine[k];
    } else if (!same(agreed[k], mine[k])) out[k] = mine[k] ?? null;
  }
  return out;
}

export function withParts(copy: Copy, parts: Copy): Copy {
  return Object.fromEntries(Object.entries({ ...copy, ...parts }).filter(([, v]) => v !== null && v !== undefined));
}

/** Which lines two texts have in common, in order: line number in the first, to line number in the second. */
function inCommon(a: string[], b: string[]): Map<number, number> {
  const out = new Map<number, number>();
  let from = 0;
  let [x, y] = [a.length, b.length];
  while (from < x && from < y && a[from] === b[from]) out.set(from, from++);
  while (x > from && y > from && a[x - 1] === b[y - 1]) out.set(--x, --y);
  const [rows, cols] = [x - from, y - from];
  const long = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
  for (let i = rows - 1; i >= 0; i--) for (let j = cols - 1; j >= 0; j--) long[i][j] = a[from + i] === b[from + j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  for (let i = 0, j = 0; i < rows && j < cols; )
    if (a[from + i] === b[from + j]) out.set(from + i++, from + j++);
    else if (long[i + 1][j] >= long[i][j + 1]) i++;
    else j++;
  return out;
}

/** The words around `part` when `all` is `part` with something added before or after it. */
function around(all: string[], part: string[]): [string[], string[]] | null {
  for (let i = 0; i + part.length <= all.length; i++) if (part.every((l, k) => all[i + k] === l)) return [all.slice(0, i), all.slice(i + part.length)];
  return null;
}

/**
 * Joins two versions of a text, paragraph by paragraph. When both rewrote the same paragraph the two stay, one
 * after the other, because nobody's writing may disappear.
 */
export function joinTexts(base: string, mine: string, theirs: string): { text: string; both: boolean } {
  const [b, m, t] = [base, mine, theirs].map((s) => s.split('\n'));
  const [toMine, toTheirs] = [inCommon(b, m), inCommon(b, t)];
  const out: string[] = [];
  let both = false;
  let [bi, mi, ti] = [0, 0, 0];
  const between = (be: number, me: number, te: number) => {
    const [was, my, their] = [b.slice(bi, be), m.slice(mi, me), t.slice(ti, te)];
    if (same(my, their) || same(their, was)) return out.push(...my);
    if (same(my, was)) return out.push(...their);
    // One of them only added lines around what the other rewrote.
    const [byThem, byMe] = [around(their, was), around(my, was)];
    if (byThem) return out.push(...byThem[0], ...my, ...byThem[1]);
    if (byMe) return out.push(...byMe[0], ...their, ...byMe[1]);
    both = true;
    return out.push(...my, ...(my.length && their.length && my[my.length - 1].trim() && their[0].trim() ? [''] : []), ...their);
  };
  for (let i = 0; i < b.length; i++) {
    const [me, te] = [toMine.get(i), toTheirs.get(i)];
    if (me === undefined || te === undefined) continue;
    between(i, me, te);
    out.push(b[i]);
    [bi, mi, ti] = [i + 1, me + 1, te + 1];
  }
  between(b.length, m.length, t.length);
  return { text: out.join('\n'), both };
}

/** Imported answers of both, each once. An agreed copy may hold only their ids. */
function joinAnswers(a: unknown, b: unknown): unknown[] {
  const all = new Map<string, Thing>();
  for (const list of [a, b])
    for (const r of (Array.isArray(list) ? list : []) as (Thing & { id: string })[]) if ('tooCheap' in r && !all.has(r.id)) all.set(r.id, r);
  return [...all.values()];
}

export interface Joined<T> {
  value: T;
  /** Where both changed the same thing in different ways, and this person's version was kept. */
  clashes: string[];
  /** Texts in which both rewrote the same paragraph, so both versions are there now. */
  both: string[];
}
type Found = Pick<Joined<unknown>, 'clashes' | 'both'>;

/** Three-way join. Only one side changed something: that change counts. Both did: this person's stays, and it is reported. */
function join(base: unknown, mine: unknown, theirs: unknown, at: string, found: Found): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (isThing(mine) && isThing(theirs)) {
    const was = isThing(base) ? base : {};
    const out: Thing = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = join(was[k], mine[k], theirs[k], at ? `${at}.${k}` : k, found);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  const list = (x: unknown) => hasIds(x) || (Array.isArray(x) && !x.length);
  if (list(mine) && list(theirs) && (hasIds(mine) || hasIds(theirs))) {
    type Item = Thing & { id: string };
    const by = (x: unknown) => new Map((Array.isArray(x) ? (x as Item[]) : []).map((i) => [i.id, i]));
    const [b, m, t] = [by(base), by(mine), by(theirs)];
    const order = same([...t.keys()], [...b.keys()]) ? [...m.keys(), ...t.keys()] : [...t.keys(), ...m.keys()];
    const out: Item[] = [];
    for (const id of new Set(order)) {
      const [was, my, their] = [b.get(id), m.get(id), t.get(id)];
      if (my && their) out.push(join(was, my, their, `${at}.${id}`, found) as Item);
      // Gone on one side. It stays gone, unless the other side has worked on it since.
      else if (!was || !same(was, my ?? their)) out.push((my ?? their)!);
    }
    return out;
  }
  if (isWords(mine) && isWords(theirs) && (base === undefined || isWords(base))) {
    const was = (base ?? []) as string[];
    const kept = theirs.filter((w) => mine.includes(w) || !was.includes(w));
    return [...kept, ...mine.filter((w) => !theirs.includes(w) && !was.includes(w))];
  }
  // One side removed it while the other changed it: the work stays.
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  if (LONG.test(at) && typeof mine === 'string' && typeof theirs === 'string') {
    const { text, both } = joinTexts(typeof base === 'string' ? base : '', mine, theirs);
    if (both) found.both.push(at);
    return text;
  }
  // Dates move by themselves, so two of them are not a disagreement.
  if (!/At$/.test(at)) found.clashes.push(at);
  return mine;
}
/** Where people write more than a few words. */
const LONG = /(^|\.)(content|note)$/;

/** Joins two people's changes to one list of things with an id, such as plans. */
export const joinLists = <T extends { id: string }>(base: T[], mine: T[], theirs: T[]): T[] => join(base, mine, theirs, '', { clashes: [], both: [] }) as T[];

/** Brings what the others did into this person's copy. */
export function joinCopies(agreed: Copy, mine: Copy, theirs: Copy): Joined<Copy> {
  const found: Found = { clashes: [], both: [] };
  const { responses: r1, ...my } = mine;
  const { responses: r2, ...their } = theirs;
  const { responses: _r, ...was } = agreed;
  return { value: { ...(join(was, my, their, '', found) as Copy), responses: joinAnswers(r1, r2) }, ...found };
}

/** A copy that this version of the app can open. */
export function readable(copy: Copy): boolean {
  const { questions, pack } = copy;
  return (
    ['slug', 'name', 'product', 'currency', 'billing', 'status'].every((k) => typeof copy[k] === 'string') &&
    ['draft', 'fielding', 'completed'].includes(copy.status as string) &&
    typeof copy.targetResponses === 'number' &&
    isThing(copy.segmentMix) &&
    isThing(questions) &&
    Object.values(questions).every((q) => typeof q === 'string') &&
    ['responses', 'memos'].every((k) => copy[k] === undefined || Array.isArray(copy[k])) &&
    (pack === undefined || (isThing(pack) && ['features', 'today', 'options'].every((k) => Array.isArray(pack[k])) && isThing(pack.market)))
  );
}

/** Puts a shared copy into this person's project. Their own answers from the link and what they are trying out stay. */
export function intoStudy(copy: Copy, before: Study | undefined, id: string, at: string): { study: Omit<Study, 'team'>; memos: Memo[] } {
  const { memos, responses, pack, ...rest } = copy as Copy & { memos?: Memo[]; responses?: VWResponse[]; pack?: Pack };
  const live = (before?.responses ?? []).filter((r) => fromLink(id, r));
  const options = new Set((pack?.options ?? []).map((o) => o.id));
  const own = before?.pack;
  const opened = own?.opened && options.has(own.opened) ? own.opened : undefined;
  const plans: Pack | undefined = pack && {
    ...pack,
    ...(own?.draft ? { draft: own.draft } : {}),
    ...(opened ? { opened } : {}),
    compare: (own?.compare ?? []).filter((c) => options.has(c)),
  };
  return {
    study: { ...(rest as unknown as Study), id, updatedAt: at, responses: [...(responses ?? []), ...live], ...(plans ? { pack: plans } : {}) },
    memos: (memos ?? []).map((m) => ({ ...m, studyId: id })),
  };
}

/** What is kept in the browser between visits. Imported answers are kept by id only, to save room. */
export const lighter = (copy: Copy): Copy => ({ ...copy, responses: [...idsOf(copy.responses)].map((id) => ({ id })) });
