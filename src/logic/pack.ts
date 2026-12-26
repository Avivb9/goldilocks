import { money, nicePrice, num, slugify, startingPrices, uid } from './format';
import { ASSUMED, buyerMix, comparePlans, featureShares, MAX_FEATURES, MAX_PLANS, splitToday, type PackResult, type Span } from './packModel';
import type { Fact, FactKind } from './recommendation';
import { SEGMENT_LABEL, SEGMENT_SIZE, SEGMENTS, type AskedFeature, type Pack, type PackFeature, type PackOption, type Plan, type Scenario, type Study, type VWResponse } from './types';

/** Everything done to a project's plans and options. Each function returns a new pack and changes nothing in place. */

export const MAX_COMPARE = 3;
export const DRAFT_NAME = 'Option A';

export const copyPlans = (plans: Plan[]): Plan[] => plans.map((p) => ({ ...p, features: [...p.features] }));
/** The plans being tried out. */
export const triedPlans = (pack: Pack): Plan[] => pack.draft ?? pack.today;
export const openedOption = (pack: Pack): PackOption | undefined => pack.options.find((o) => o.id === pack.opened);
export const surveyedPlan = (pack: Pack): Plan | undefined => pack.today.find((p) => p.id === pack.surveyed) ?? pack.today[0];

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const samePlan = (a: Plan, b: Plan) => a.id === b.id && a.name === b.name && a.price === b.price && a.seatLimit === b.seatLimit && sameSet(a.features, b.features);
export const samePlans = (a: Plan[], b: Plan[]) => a.length === b.length && a.every((p, i) => samePlan(p, b[i]));

// ---- Starting -----------------------------------------------------------------------------------

export const newPlan = (patch: Partial<Plan> = {}): Plan => ({ id: uid('plan'), name: '', price: 0, seatLimit: null, features: [], ...patch });

const roundPrice = (v: number) => (v < 10 ? Math.round(v * 100) / 100 : Math.round(v));

/** The first change worth trying: the price the answers point to, or a tenth more when that is today's price. */
export function firstTry(price: number, best: number): number {
  const b = roundPrice(best);
  return b !== price ? b : roundPrice(price * 1.1);
}

export function startPack(today: Plan[], surveyed: string, best: number, extra: Partial<Pack> = {}): Pack {
  const pack: Pack = { features: [], options: [], compare: [], market: {}, ...extra, today: copyPlans(today), surveyed };
  const main = surveyedPlan(pack);
  if (!main) return pack;
  return setDraft(pack, pack.today.map((p) => (p.id === main.id ? { ...p, price: firstTry(p.price, best) } : p)));
}

/** Three plans to start from when nothing is on sale: around the range, with the middle one at the price fewest object to. */
export function suggestedPlans(low: number, best: number, high: number): Plan[] {
  const [a, b, c] = startingPrices(low, best, high);
  return [newPlan({ name: 'Basic', price: a }), newPlan({ name: 'Standard', price: b }), newPlan({ name: 'Plus', price: Math.max(c, nicePrice(b * 1.5)) })];
}

/** Plans saved in the older example lab, turned into plans a project can use. */
export const plansFromScenario = (s: Pick<Scenario, 'tiers'>): Plan[] => s.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price, seatLimit: t.seatLimit, features: [...t.features] }));

// ---- Trying things out --------------------------------------------------------------------------

export function setDraft(pack: Pack, plans: Plan[]): Pack {
  const { draft: _, ...rest } = pack;
  // An opened option may be the same as today, and is still being looked at.
  return samePlans(plans, pack.today) && !pack.opened ? rest : { ...rest, draft: copyPlans(plans).map(({ share: _share, ...p }) => p) };
}

export const changePlan = (pack: Pack, planId: string, patch: Partial<Plan>): Pack => setDraft(pack, triedPlans(pack).map((p) => (p.id === planId ? { ...p, ...patch } : p)));

export function toggleFeature(plan: Plan, featureId: string): Plan {
  return { ...plan, features: plan.features.includes(featureId) ? plan.features.filter((x) => x !== featureId) : [...plan.features, featureId] };
}

/** Back to today's plans, with nothing open. */
export function resetDraft(pack: Pack): Pack {
  const { draft: _, opened: __, ...rest } = pack;
  return rest;
}

/** What was changed since the option was opened, or since today when none is. */
export function hasUnsaved(pack: Pack): boolean {
  const open = openedOption(pack);
  return open ? !samePlans(triedPlans(pack), open.plans) : !samePlans(triedPlans(pack), pack.today);
}

/**
 * Carries a correction of today's plans over to plans that were made from them. Whatever was left as it was
 * follows the correction. Whatever was changed on purpose stays.
 */
export function rebase(plans: Plan[], before: Plan[], after: Plan[]): Plan[] {
  const out: Plan[] = [];
  for (const p of plans) {
    const was = before.find((x) => x.id === p.id);
    const now = after.find((x) => x.id === p.id);
    if (!was) out.push(p);
    else if (!now) {
      // Removed from today. It only stays if this set of plans had changed it.
      if (!samePlan(p, was)) out.push(p);
    } else
      out.push({
        ...p,
        name: p.name === was.name ? now.name : p.name,
        price: p.price === was.price ? now.price : p.price,
        seatLimit: p.seatLimit === was.seatLimit ? now.seatLimit : p.seatLimit,
        features: [
          ...now.features.filter((f) => p.features.includes(f) || !was.features.includes(f)),
          ...p.features.filter((f) => !was.features.includes(f) && !now.features.includes(f)),
        ],
      });
  }
  for (const now of after) if (!before.some((x) => x.id === now.id) && !out.some((x) => x.id === now.id)) out.push({ ...now, features: [...now.features] });
  // Same order as today, with plans that only exist here at the end.
  const at = (p: Plan) => {
    const i = after.findIndex((x) => x.id === p.id);
    return i < 0 ? after.length : i;
  };
  return out.map((p, i) => ({ p, i })).sort((a, b) => at(a.p) - at(b.p) || a.i - b.i).map((x) => x.p);
}

/** Corrects what is sold today. Everything made from it follows. */
export function setToday(pack: Pack, today: Plan[], patch: Partial<Pick<Pack, 'surveyed' | 'unsold'>> = {}): Pack {
  const next: Pack = {
    ...pack,
    ...patch,
    today: copyPlans(today),
    options: pack.options.map((o) => ({ ...o, plans: rebase(o.plans, pack.today, today) })),
  };
  if (!next.today.some((p) => p.id === next.surveyed)) next.surveyed = next.today[0]?.id ?? '';
  return pack.draft ? setDraft(next, rebase(pack.draft, pack.today, today)) : next;
}

// ---- Features -----------------------------------------------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Splits pasted text into feature names: one a line, or separated by commas, semicolons or bullets. */
export const featureNames = (text: string): string[] =>
  text
    .split(/[\n;,•]+/)
    .map((s) => s.replace(/^[\s\-*✓✔]+/, '').trim())
    .filter(Boolean);

/** Adds features by name. Names that are there already, or don't fit any more, are left out. */
export function addFeatures(pack: Pack, names: string[]): { pack: Pack; added: PackFeature[] } {
  const added: PackFeature[] = [];
  for (const raw of names) {
    const name = raw.trim().slice(0, 60);
    if (!name || pack.features.length + added.length >= MAX_FEATURES) continue;
    if ([...pack.features, ...added].some((f) => sameName(f.name, name))) continue;
    added.push({ id: featureId(name, [...pack.features, ...added]), name });
  }
  return { pack: added.length ? { ...pack, features: [...pack.features, ...added] } : pack, added };
}

/** The most features one survey asks about. A longer list gets tired answers. */
export const MAX_ASKED = 10;

/** Every feature the project knows by name: in its plans, in its survey, or from an imported file. */
export function knownFeatures(study: Pick<Study, 'pack' | 'asks'>): AskedFeature[] {
  const inPlans = study.pack?.features ?? [];
  return [...inPlans.map(({ id, name }) => ({ id, name })), ...(study.asks ?? []).filter((a) => !inPlans.some((f) => f.id === a.id))];
}

/** Turns names into features, keeping the id of any name the project already knows. */
export function askedFrom(study: Pick<Study, 'pack' | 'asks'>, names: string[], max = MAX_FEATURES): AskedFeature[] {
  const known = knownFeatures(study);
  const out: AskedFeature[] = [];
  for (const raw of names) {
    const name = raw.trim().slice(0, 60);
    if (!name || out.length >= max || out.some((f) => sameName(f.name, name))) continue;
    const same = known.find((f) => sameName(f.name, name));
    out.push(same && !out.some((f) => f.id === same.id) ? { id: same.id, name } : { id: featureId(name, [...known, ...out]), name });
  }
  return out;
}

/** Puts the features people were asked about on the plans' feature list, where their answers are used. */
export function withAsked(pack: Pack, asks: AskedFeature[] | undefined): Pack {
  if (!asks?.length) return pack;
  const fresh = asks.filter((a) => !pack.features.some((f) => f.id === a.id));
  const features = [...pack.features.map((f) => (asks.some((a) => a.id === f.id) ? { ...f, asked: true } : f)), ...fresh.map((a) => ({ ...a, asked: true }))].slice(0, MAX_FEATURES);
  return { ...pack, features };
}

/**
 * Answers read from a file name features in words. This matches the words to the project's features, adds
 * the ones it has not seen, and returns what to change on the project.
 */
export function learnFeatures(study: Pick<Study, 'pack' | 'asks'>, names: string[], answers: VWResponse[]): { asks?: AskedFeature[]; pack?: Pack; answers: VWResponse[] } {
  if (!names.length) return { asks: study.asks, pack: study.pack, answers };
  const known = knownFeatures(study);
  const room = Math.max(0, MAX_FEATURES - known.length);
  const isNew = (n: string) => !known.some((f) => sameName(f.name, n));
  const kept = [...names.filter((n) => !isNew(n)), ...names.filter(isNew).slice(0, room)];
  const found = askedFrom(study, kept);
  const ids = (picked: string[] | undefined) => picked && [...new Set(picked.flatMap((n) => found.find((f) => sameName(f.name, n))?.id ?? []))];
  const asks = [...(study.asks ?? []), ...found.filter((f) => !study.asks?.some((a) => a.id === f.id))];
  return {
    asks,
    pack: study.pack && withAsked(study.pack, found),
    answers: answers.map((r) => (r.must || r.extra ? { ...r, must: ids(r.must), extra: ids(r.extra) } : r)),
  };
}

/** Readable ids, because they also travel in answers and exports. */
function featureId(name: string, taken: AskedFeature[]): string {
  const base = /[a-z0-9]/i.test(name) ? slugify(name) : uid('f');
  let id = base;
  for (let i = 2; taken.some((f) => f.id === id); i++) id = `${base}-${i}`;
  return id;
}

export const updateFeature = (pack: Pack, id: string, patch: Partial<PackFeature>): Pack => ({ ...pack, features: pack.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

export function removeFeature(pack: Pack, id: string): Pack {
  const strip = (plans: Plan[]) => plans.map((p) => ({ ...p, features: p.features.filter((f) => f !== id) }));
  return {
    ...pack,
    features: pack.features.filter((f) => f.id !== id),
    today: strip(pack.today),
    ...(pack.draft ? { draft: strip(pack.draft) } : {}),
    options: pack.options.map((o) => ({ ...o, plans: strip(o.plans) })),
  };
}

// ---- Options ------------------------------------------------------------------------------------

export function freeName(pack: Pack, name: string, except?: string): string {
  const taken = pack.options.filter((o) => o.id !== except).map((o) => o.name);
  const clean = name.trim() || 'Option';
  if (!taken.some((t) => sameName(t, clean))) return clean;
  for (let i = 2; ; i++) if (!taken.some((t) => sameName(t, `${clean} ${i}`))) return `${clean} ${i}`;
}

/** "Pro at $99, with SSO": a name from what was changed, to save people from making one up. */
export function suggestName(pack: Pack, plans: Plan[], m: (v: number) => string): string {
  const parts: string[] = [];
  for (const p of plans) {
    const t = pack.today.find((x) => x.id === p.id);
    if (!t) {
      parts.push(`new ${p.name || 'plan'} at ${m(p.price)}`);
      continue;
    }
    const added = p.features.filter((f) => !t.features.includes(f)).map((f) => pack.features.find((x) => x.id === f)?.name ?? '');
    if (p.price !== t.price) parts.push(`${p.name} at ${m(p.price)}${added.length === 1 ? ` with ${added[0]}` : ''}`);
    else if (added.length === 1) parts.push(`${added[0]} in ${p.name}`);
    else if (added.length > 1) parts.push(`${added.length} more features in ${p.name}`);
  }
  for (const t of pack.today) if (!plans.some((p) => p.id === t.id)) parts.push(`no ${t.name}`);
  const text = parts.slice(0, 2).join(', ');
  return freeName(pack, text ? text[0].toUpperCase() + text.slice(1) : 'Option A');
}

export function saveOption(pack: Pack, name: string, note: string, now = new Date().toISOString(), id = uid('opt')): Pack {
  const plans = copyPlans(triedPlans(pack)).map(({ share: _, ...p }) => p);
  const option: PackOption = { id, name: freeName(pack, name), note: note.trim(), plans, createdAt: now, updatedAt: now };
  return { ...pack, options: [...pack.options, option], opened: id, draft: copyPlans(plans), compare: [...pack.compare, id].slice(-MAX_COMPARE) };
}

/** Writes what is being tried into the option that is open. */
export function saveOpened(pack: Pack, now = new Date().toISOString()): Pack {
  if (!openedOption(pack)) return pack;
  const plans = copyPlans(triedPlans(pack));
  return { ...pack, options: pack.options.map((o) => (o.id === pack.opened ? { ...o, plans, updatedAt: now } : o)) };
}

export function openOption(pack: Pack, id: string): Pack {
  const o = pack.options.find((x) => x.id === id);
  return o ? { ...pack, opened: id, draft: copyPlans(o.plans) } : pack;
}

export const renameOption = (pack: Pack, id: string, name: string, note: string, now = new Date().toISOString()): Pack => ({
  ...pack,
  options: pack.options.map((o) => (o.id === id ? { ...o, name: freeName(pack, name, id), note: note.trim(), updatedAt: now } : o)),
});

export function duplicateOption(pack: Pack, id: string, now = new Date().toISOString(), nid = uid('opt')): Pack {
  const o = pack.options.find((x) => x.id === id);
  if (!o) return pack;
  return { ...pack, options: [...pack.options, { ...o, id: nid, name: freeName(pack, `${o.name} (copy)`), plans: copyPlans(o.plans), createdAt: now, updatedAt: now }] };
}

export function deleteOption(pack: Pack, id: string): Pack {
  const next: Pack = { ...pack, options: pack.options.filter((o) => o.id !== id), compare: pack.compare.filter((x) => x !== id) };
  if (next.chosen === id) delete next.chosen;
  // The plans stay on screen. They are simply not saved any more.
  if (next.opened === id) delete next.opened;
  return next;
}

export function toggleCompare(pack: Pack, id: string): Pack {
  if (pack.compare.includes(id)) return { ...pack, compare: pack.compare.filter((x) => x !== id) };
  return pack.compare.length >= MAX_COMPARE ? pack : { ...pack, compare: [...pack.compare, id] };
}

/** The option becomes what is sold today. The plans it replaces are kept as an option. */
export function sellOption(pack: Pack, id: string, now = new Date().toISOString()): Pack {
  const o = pack.options.find((x) => x.id === id);
  if (!o) return pack;
  const before: PackOption = { id: uid('opt'), name: freeName(pack, 'Plans before the change'), note: `What was sold until “${o.name}” went live.`, plans: copyPlans(pack.today).map(({ share: _, ...p }) => p), createdAt: now, updatedAt: now };
  const next: Pack = resetDraft({ ...pack, today: copyPlans(o.plans), options: [...pack.options.filter((x) => x.id !== id), before], compare: pack.compare.filter((x) => x !== id) });
  delete next.unsold;
  if (next.chosen === id) delete next.chosen;
  if (!next.today.some((p) => p.id === next.surveyed)) next.surveyed = next.today[0]?.id ?? '';
  return next;
}

// ---- Differences --------------------------------------------------------------------------------

export interface PlanChange {
  /** The plans with only this change made to today's. */
  plans: Plan[];
  planId: string;
  text: string;
}

export const seatsText = (n: number | null) => (n === null ? 'No user limit' : n === 1 ? '1 user' : `Up to ${num(n)} users`);
const seatsInText = (n: number | null) => seatsText(n).replace(/^(No|Up)/, (x) => x.toLowerCase());

/** What a set of plans changes about one of today's plans, in a few words each. */
export function planNotes(pack: Pack, plan: Plan, m: (v: number) => string, withPrice = true): string[] {
  const t = pack.today.find((x) => x.id === plan.id);
  if (!t) return ['New plan'];
  const name = (id: string) => pack.features.find((f) => f.id === id)?.name ?? '';
  const added = plan.features.filter((f) => !t.features.includes(f)).map(name);
  const gone = t.features.filter((f) => !plan.features.includes(f)).map(name);
  const list = (xs: string[]) => (xs.length > 2 ? `${xs.length} features` : xs.join(' and '));
  return [
    ...(withPrice && plan.price !== t.price ? [`Was ${m(t.price)}`] : []),
    ...(plan.name !== t.name ? [`Was called ${t.name}`] : []),
    ...(added.length ? [`With ${list(added)}`] : []),
    ...(gone.length ? [`Without ${list(gone)}`] : []),
    ...(plan.seatLimit !== t.seatLimit ? [seatsText(plan.seatLimit)] : []),
  ];
}

/** Every single change between today's plans and these, each with the plans it would give on its own. */
export function changesFrom(pack: Pack, plans: Plan[], m: (v: number) => string): PlanChange[] {
  const out: PlanChange[] = [];
  const name = (id: string) => pack.features.find((f) => f.id === id)?.name ?? 'a feature';
  const alone = (id: string, patch: Partial<Plan>) => pack.today.map((t) => (t.id === id ? { ...t, ...patch } : t));
  for (const p of plans) {
    const t = pack.today.find((x) => x.id === p.id);
    if (!t) {
      out.push({ planId: p.id, text: `Adding ${p.name || 'a plan'} at ${m(p.price)}`, plans: [...pack.today, p] });
      continue;
    }
    if (p.price !== t.price) out.push({ planId: p.id, text: `${t.name} from ${m(t.price)} to ${m(p.price)}`, plans: alone(p.id, { price: p.price }) });
    for (const f of p.features) if (!t.features.includes(f)) out.push({ planId: p.id, text: `Adding ${name(f)} to ${t.name}`, plans: alone(p.id, { features: [...t.features, f] }) });
    for (const f of t.features) if (!p.features.includes(f)) out.push({ planId: p.id, text: `Taking ${name(f)} out of ${t.name}`, plans: alone(p.id, { features: t.features.filter((x) => x !== f) }) });
    if (p.seatLimit !== t.seatLimit) out.push({ planId: p.id, text: `${t.name} with ${seatsInText(p.seatLimit)} instead of ${seatsInText(t.seatLimit)}`, plans: alone(p.id, { seatLimit: p.seatLimit }) });
  }
  for (const t of pack.today) if (!plans.some((p) => p.id === t.id)) out.push({ planId: t.id, text: `Dropping ${t.name}`, plans: pack.today.filter((x) => x.id !== t.id) });
  return out;
}

// ---- Reading the result -------------------------------------------------------------------------

export type Verdict = 'more' | 'less' | 'same' | 'unclear';

/** Below this, a change in revenue is too small to talk about. */
const TINY = 0.01;

export function verdictOf(s: Span): Verdict {
  if (Math.abs(s.low) < TINY && Math.abs(s.high) < TINY) return 'same';
  if (s.low > -0.005) return 'more';
  if (s.high < 0.005) return 'less';
  return 'unclear';
}

const pc = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;

/** "3% to 9% more", "6% to 14% less", "9% less to 7% more". Smaller first, so it reads naturally. */
export function changeText(s: Span): string {
  const lo = Math.round(s.low * 100);
  const hi = Math.round(s.high * 100);
  if (lo === 0 && hi === 0) return 'about the same';
  if (lo >= 0) return lo === hi ? `about ${hi}% more` : lo === 0 ? `up to ${hi}% more` : `${lo}% to ${hi}% more`;
  if (hi <= 0) return lo === hi ? `about ${-lo}% less` : hi === 0 ? `up to ${-lo}% less` : `${-hi}% to ${-lo}% less`;
  return `${-lo}% less to ${hi}% more`;
}

/** Goes after changeText: "3% to 9% more than today", "about the same as today". */
export const comparedWith = (s: Span, what: string) => (changeText(s) === 'about the same' ? ` as ${what}` : ` than ${what}`);

/** "5 to 12 of every 100", or "none". For shares that can't be negative. */
export function shareText(s: Span): string {
  const lo = Math.round(s.low * 100);
  const hi = Math.round(s.high * 100);
  if (hi === 0) return 'almost none';
  return lo === hi ? `about ${hi}%` : `${lo}% to ${hi}%`;
}

export { pc as percent };

// ---- Where the numbers come from ----------------------------------------------------------------

/** Every number the result rests on, with a label that says how far to trust it. */
export function packFacts(study: Pick<Study, 'currency' | 'billing' | 'sample'>, pack: Pack, answers: VWResponse[], result: PackResult): Fact[] {
  const m = (v: number) => money(v, study.currency, v % 1 !== 0 ? 2 : 0);
  const fact = (key: string, label: string, value: number, display: string, kind: FactKind, source: string): Fact => ({ key, label, value, display, kind, source });
  const what = study.sample ? 'simulated answers' : 'answers';
  const out: Fact[] = [];
  const main = surveyedPlan(pack);
  out.push(fact('buyers', 'Buyers in this comparison', answers.length, num(answers.length), 'measured', `Each one of your ${what} counts as one buyer, with their own prices. Extreme ones are left out.`.replace('your ', study.sample ? 'the ' : 'your ')));
  if (result.revenue)
    out.push(fact('revenue', 'Change in revenue from new buyers', result.revenue.mid, changeText(result.revenue), 'estimated', `Every buyer picks the plan that suits them best, today and with the change. That is repeated ${num(242)} times with a different group of buyers and a different point where they stop. The middle 80% of the results make the range.`));
  out.push(fact('leave', 'Buyers you win today and would lose', result.leave.mid, shareText(result.leave), 'estimated', 'Buyers who take one of today’s plans and none of the new ones, from the same repeats.'));
  out.push(fact('stop', 'Where a buyer stops', 0.5, 'Between their two highest prices', 'assumed', `The survey asked at what price ${main?.name || 'the plan'} is expensive and at what price it is too expensive. People stop somewhere in between. The repeats try the whole gap.`));
  const doubters = main && !pack.unsold ? answers.filter((r) => r.tooCheap >= main.price).length / Math.max(1, answers.length) : 0;
  if (main && doubters > 0)
    out.push(fact('doubt', `Find ${m(main.price)} too cheap to trust`, doubters, pc(doubters), 'measured', `Counted from the ${what}. You already sell at that price, so a higher one gets no credit for winning them.`));
  for (const p of pack.today) out.push(fact(`price.${p.id}`, `${p.name}, price today`, p.price, m(p.price), pack.unsold ? 'assumed' : 'entered', pack.unsold ? 'A first idea. Nobody pays this yet.' : `The price you typed in, ${study.billing === 'annual' ? 'a year' : 'a month'}.`));
  if (pack.today.length > 1) {
    const { split, typed } = splitToday(pack.today);
    out.push(
      fact('split', 'Who takes which plan today', 0, pack.today.map((p) => `${p.name} ${Math.round(split[p.id] * 100)}%`).join(', '), typed ? 'entered' : 'assumed', typed ? 'The split of new customers you typed in.' : 'An even split, until you type in the real one. It has a large effect on the result.'),
    );
  }
  const mix = buyerMix(answers, pack.market.mix);
  out.push(
    fact('mix', 'Company sizes among buyers', 0, SEGMENTS.filter((s) => mix[s] > 0).map((s) => `${SEGMENT_LABEL[s]} ${Math.round(mix[s] * 100)}%`).join(', '), pack.market.mix ? 'entered' : 'measured', pack.market.mix ? 'The mix you typed in. Answers from each size count for more or less to match it.' : `The mix in the ${what}. Change it if your real buyers differ.`),
  );
  const limits = [...pack.today, ...triedPlans(pack)].some((p) => p.seatLimit !== null) || pack.market.perSeat;
  if (limits)
    for (const s of SEGMENTS) {
      if (mix[s] === 0) continue;
      const typed = pack.market.seats?.[s];
      out.push(fact(`seats.${s}`, `Users at a typical company, ${SEGMENT_SIZE[s]}`, typed ?? ASSUMED.seats[s], num(typed ?? ASSUMED.seats[s]), typed === undefined ? 'assumed' : 'entered', 'Decides who outgrows a plan with a user limit. Real companies are spread around this number.'));
    }
  if (pack.features.length) {
    const shares = featureShares(answers, pack.features);
    out.push(fact('worth', 'How much more a wanted feature is worth', pack.market.worth ?? ASSUMED.worth, `${Math.round((pack.market.worth ?? ASSUMED.worth) * 100)}% of the price`, pack.market.worth === undefined ? 'assumed' : 'entered', 'For buyers who would pay extra for it. The survey asks which features, not how much.'));
    for (const f of pack.features) {
      const s = shares[f.id];
      const say = (kind: FactKind, name: string) => (kind === 'measured' ? `Counted from ${num(s.asked)} ${study.sample ? 'simulated ' : ''}answers to the feature questions.` : kind === 'entered' ? 'Typed in by you.' : `A starting value. Ask buyers which features they ${name}, or type in what you know.`);
      out.push(fact(`must.${f.id}`, `Won’t buy without ${f.name}`, s.must, pc(s.must), s.mustKind, say(s.mustKind, 'can’t do without')));
      out.push(fact(`extra.${f.id}`, `Would pay more for ${f.name}`, s.extra, pc(s.extra), s.extraKind, say(s.extraKind, 'would pay extra for')));
    }
  }
  return out;
}

/** What stops a set of plans from being compared. Empty when it is fine. */
export function planProblems(plans: Plan[]): string[] {
  const out: string[] = [];
  if (!plans.length) out.push('Add at least one plan.');
  if (plans.length > MAX_PLANS) out.push(`Keep it to ${MAX_PLANS} plans.`);
  if (plans.some((p) => !p.name.trim())) out.push('Give every plan a name.');
  if (plans.some((p) => !(p.price > 0))) out.push('Give every plan a price above zero.');
  const names = plans.map((p) => p.name.trim().toLowerCase()).filter(Boolean);
  if (new Set(names).size < names.length) out.push('Two plans have the same name.');
  return out;
}

export { comparePlans };
