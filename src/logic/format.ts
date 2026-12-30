import type { Currency } from './types';

const SYMBOL: Record<Currency, string> = { USD: '$', EUR: '€', GBP: '£' };

export function currencySymbol(c: Currency = 'USD'): string {
  return SYMBOL[c];
}

/** Prices worth showing on a page: whole numbers, or cents when they are small. */
export const roundPrice = (v: number) => (v < 10 ? Math.round(v * 100) / 100 : Math.round(v));

/** A round step for an axis, so it reads $0, $50, $100 and not $17, $67, $117. */
export function niceStep(from: number, to: number, parts = 4): number {
  const raw = (to - from) / parts;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
}

/** The round numbers between two ends of an axis. */
export function niceTicks(from: number, to: number, parts = 4): number[] {
  const step = niceStep(from, to, parts);
  const first = Math.ceil(from / step - 1e-9);
  return Array.from({ length: parts * 2 }, (_, i) => Number(((first + i) * step).toFixed(4))).filter((t) => t <= to);
}

/** A price as text. Below 10 it keeps its cents, because there a dollar is a big step. */
export function money(v: number | null | undefined, c: Currency = 'USD', digits?: number): string {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  digits ??= roundPrice(Math.abs(v)) % 1 === 0 ? 0 : 2;
  const sign = v < 0 ? '-' : '';
  return `${sign}${SYMBOL[c]}${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function num(v: number, digits = 0): string {
  if (!isFinite(v)) return '—';
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A price somebody typed, with the cents they typed. */
export const typedPrice = (v: number, c: Currency = 'USD') => money(v, c, v % 1 === 0 ? 0 : 2);

/** A share with one decimal only when it says something: 15%, 12.5%. */
export const share = (v: number) => `${Number((v * 100).toFixed(1))}%`;
/** The share a test has to reach, seen from today's share. Whole numbers, unless that hides the gap. */
export const shareToReach = (v: number, today: number) => (v >= 0.1 && Math.abs(today - v) >= 0.02 ? share(Math.round(v * 100) / 100) : share(v));

export function pct(v: number, digits = 1): string {
  if (!isFinite(v)) return '—';
  return `${(v * 100).toFixed(digits)}%`;
}

/** Signed relative change, e.g. +11% / -8% */
export function signedPct(v: number, digits = 0): string {
  if (!isFinite(v)) return '—';
  const s = (v * 100).toFixed(digits);
  return `${v > 0 ? '+' : ''}${s === '-0' ? '0' : s}%`;
}

export function relChange(next: number, prev: number): number {
  if (prev === 0) return next === 0 ? 0 : 1;
  return (next - prev) / Math.abs(prev);
}

/** Rounds to the nearest "charm" price ending in 9 (29, 79, 199) */
export function nicePrice(x: number): number {
  if (x < 15) return Math.max(1, Math.round(x));
  const step = x < 200 ? 10 : x < 1000 ? 50 : 100;
  return Math.round((x + 1) / step) * step - 1;
}

/** Three starting plan prices from the accepted range and the start price. */
export function startingPrices(low: number, best: number, high: number): [number, number, number] {
  const cap = (p: number) => Math.min(5000, Math.max(1, p));
  // Rounding must never push the middle plan out of the range buyers accept.
  const middle = nicePrice(best);
  return [cap(nicePrice(low * 0.5)), cap(middle >= low && middle <= high ? middle : Math.round(best)), cap(nicePrice(high * 2))];
}

/** A length of time people can picture: weeks, or years once there are more than two of them. */
export const timeText = (weeks: number): string => (weeks > 104 ? `${num(Math.round(weeks / 52))} years` : `${num(weeks)} ${weeks === 1 ? 'week' : 'weeks'}`);

export function relativeTime(iso: string, now = Date.now()): string {
  const diff = (now - new Date(iso).getTime()) / 1000;
  if (diff < 45) return 'just now';
  if (diff < 90) return '1 min ago';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 5400) return '1 hour ago';
  if (diff < 86400) return `${Math.round(diff / 3600)} hours ago`;
  if (diff < 172800) return 'yesterday';
  if (diff < 86400 * 30) return `${Math.round(diff / 86400)} days ago`;
  return shortDate(iso);
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'study'
  );
}
