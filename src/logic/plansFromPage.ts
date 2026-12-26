import { askedFrom, newPlan } from './pack';
import { MAX_FEATURES, MAX_PLANS } from './packModel';
import type { PackFeature, Plan, Study } from './types';

/** What the server copied from a pricing page. Prices are still text, exactly as the page writes them. */
export interface PageRead {
  site: string;
  /** The page was too long to read all of it. */
  cut: boolean;
  currency: string;
  perUser: boolean;
  plans: { name: string; monthly: string; monthlyWhenYearly: string; yearly: string; users: string; includes: string; features: string[] }[];
}

export interface PlansFound {
  plans: Plan[];
  features: PackFeature[];
  perSeat: boolean;
  /** Things to check, in plain sentences. */
  notes: string[];
}

/** "$1,200", "1.200 €" and "49,90" as numbers. */
export function priceNumber(s: string): number | null {
  const raw = s.match(/\d[\d.,'\s]*/)?.[0].replace(/['\s]/g, '').replace(/[.,]+$/, '');
  if (!raw) return null;
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
  // One or two digits after the last mark are cents. Three are thousands.
  const cents = last >= 0 && raw.length - last - 1 <= 2;
  const n = Number(cents ? `${raw.slice(0, last).replace(/\D/g, '')}.${raw.slice(last + 1)}` : raw.replace(/\D/g, ''));
  return Number.isFinite(n) ? n : null;
}

const names = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** Turns what the page says into plans for this project, and says what was changed or left out. */
export function plansFromPage(read: PageRead, study: Pick<Study, 'billing' | 'currency' | 'pack' | 'asks'>): PlansFound {
  const yearly = study.billing === 'annual';
  const worked: string[] = [];
  const unpriced: string[] = [];
  const free: string[] = [];
  const lower = (s: string) => s.trim().toLowerCase();

  const all = (p: PageRead['plans'][number], seen: string[] = []): string[] => {
    const base = p.includes && !seen.includes(lower(p.name)) ? read.plans.find((x) => x !== p && lower(x.name) === lower(p.includes)) : undefined;
    return [...(base ? all(base, [...seen, lower(p.name)]) : []), ...p.features];
  };
  const priced = read.plans.flatMap((p) => {
    const month = priceNumber(p.monthly);
    const less = priceNumber(p.monthlyWhenYearly);
    const year = priceNumber(p.yearly);
    if ([month, less, year].some((v) => v === 0)) {
      free.push(p.name);
      return [];
    }
    const exact = yearly ? year : month;
    const other = yearly ? (less ?? month) : (less ?? year);
    if (exact === null && other === null) {
      unpriced.push(p.name);
      return [];
    }
    if (exact === null) worked.push(p.name);
    const price = exact ?? (yearly ? other! * 12 : less ?? other! / 12);
    return [{ p, price: Math.round(price * 100) / 100 }];
  });
  const kept = priced.slice(0, MAX_PLANS);
  const features = askedFrom(study, kept.flatMap(({ p }) => all(p)), MAX_FEATURES);
  const id = (name: string) => features.find((f) => lower(f.name) === lower(name.slice(0, 60)))?.id;
  const plans = kept.map(({ p, price }) => {
    const users = priceNumber(p.users);
    return newPlan({ name: p.name, price, seatLimit: users ? Math.max(1, Math.round(users)) : null, features: [...new Set(all(p).flatMap((f) => id(f) ?? []))] });
  });

  const notes: string[] = [];
  if (read.currency && read.currency !== study.currency) notes.push(`The page shows prices in ${read.currency}, but this project uses ${study.currency}. Change the prices below to ${study.currency}.`);
  if (worked.length) notes.push(yearly ? `The page has no yearly price for ${names(worked)}, so the monthly price was multiplied by 12.` : `The price for ${names(worked)} is the monthly price on a yearly plan.`);
  if (free.length) notes.push(`${free.length === 1 ? 'The plan' : 'The plans'} ${names(free)} ${free.length === 1 ? 'costs nothing, so it was' : 'cost nothing, so they were'} left out. The comparison is about people who pay.`);
  if (unpriced.length) notes.push(`${names(unpriced)} ${unpriced.length === 1 ? 'has' : 'have'} no price on the page. Add ${unpriced.length === 1 ? 'it' : 'them'} with what a typical customer pays.`);
  if (priced.length > kept.length) notes.push(`Only the first ${MAX_PLANS} plans were added.`);
  if (read.perUser && plans.length) notes.push('Prices are for each user, so larger companies count for more. You can change this under the market settings later.');
  if (read.cut) notes.push('The page is very long, so only the part with the prices was read.');
  return { plans, features: features.map(({ id: fid, name }) => ({ id: fid, name })), perSeat: read.perUser, notes };
}
