import clsx from 'clsx';
import { money } from '../../logic/format';
import { percent, verdictOf, type Verdict } from '../../logic/pack';
import type { Span } from '../../logic/packModel';
import type { Pack, Plan, Study } from '../../logic/types';

/** Prices as this project writes them. Cents only when there are any. */
export const pricer = (study: Pick<Study, 'currency'>) => (v: number) => money(v, study.currency, v % 1 !== 0 ? 2 : 0);
export const per = (study: Pick<Study, 'billing'>) => (study.billing === 'annual' ? 'a year' : 'a month');

/** What the first column is called: plans on sale, or a first idea when nothing is. */
export const todayName = (pack: Pack) => (pack.unsold ? 'First idea' : 'Today');


export const VERDICT: Record<Verdict, string> = {
  more: 'Brings in more',
  less: 'Brings in less',
  same: 'About the same',
  unclear: 'Could go either way',
};
export const verdictText = (s: Span) => VERDICT[verdictOf(s)];

/** Plans are ordered by price, so the shade is too: the darker, the dearer. */
const SHADES = ['#c4d9cc', '#9cc2ab', '#6fa287', '#4b8f68', '#2a6d47', '#14532d'];
export function planColors(plans: Plan[]): Record<string, string> {
  const byPrice = [...plans].sort((a, b) => a.price - b.price);
  const pick: Record<number, number[]> = { 1: [5], 2: [1, 5], 3: [1, 3, 5], 4: [0, 1, 3, 5], 5: [0, 1, 2, 3, 5], 6: [0, 1, 2, 3, 4, 5] };
  const use = pick[Math.min(6, byPrice.length)] ?? [5];
  return Object.fromEntries(byPrice.map((p, i) => [p.id, SHADES[use[Math.min(i, use.length - 1)]]]));
}

const signed = (v: number) => (Math.round(v * 100) === 0 ? 'Same' : `${percent(v)} ${v < 0 ? 'less' : 'more'}`);

/**
 * A change in revenue as a stretch on a line, with "the same as today" in the middle. Left of it is less,
 * right of it is more. The words beside it say the same, so nothing depends on colour.
 */
export function SpanBar({ span, scale, size = 'md' }: { span: Span; scale?: number; size?: 'sm' | 'md' }) {
  const far = Math.max(Math.abs(span.low), Math.abs(span.high));
  const max = scale ?? [0.2, 0.5, 1, 2, 5].find((s) => far <= s) ?? Math.ceil(far);
  const x = (v: number) => 50 + (Math.max(-max, Math.min(max, v)) / max) * 50;
  const lo = x(span.low);
  const hi = Math.max(x(span.high), lo + 0.8);
  const zero = 50;
  return (
    <div aria-hidden>
      <div className={clsx('relative rounded-[4px] bg-sunken', size === 'md' ? 'h-7' : 'h-4')}>
        {lo < zero && <span className="absolute inset-y-0 rounded-l-[4px] bg-dear" style={{ left: `${lo}%`, width: `${Math.min(hi, zero) - lo}%` }} />}
        {hi > zero && <span className="absolute inset-y-0 rounded-r-[4px] bg-pine" style={{ left: `${Math.max(lo, zero)}%`, width: `${hi - Math.max(lo, zero)}%` }} />}
        <span className="absolute -inset-y-1 left-1/2 w-0.5 -translate-x-1/2 bg-ink" />
      </div>
      {size === 'md' && (
        <div className="mt-2 grid grid-cols-3 text-[13px] text-muted tabular">
          <span>{signed(-max)}</span>
          <span className="text-center">Same</span>
          <span className="text-right">{signed(max)}</span>
        </div>
      )}
    </div>
  );
}

/** The accepted range and the price today, drawn under the price slider so both share one scale. */
export function PriceTrack({ min, max, range, today, label }: { min: number; max: number; range: [number, number] | null; today: number | null; label: string }) {
  const x = (v: number) => (Math.max(min, Math.min(max, v)) - min) / (max - min);
  return (
    <div className="px-2" aria-hidden>
      <div className="relative h-3">
        {range && <span className="absolute inset-y-0 rounded-[3px] bg-vial" style={{ left: `${x(range[0]) * 100}%`, width: `${(x(range[1]) - x(range[0])) * 100}%` }} />}
        {today !== null && <span className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${x(today) * 100}%` }} />}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted">
        {range && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[3px] bg-vial" /> Accepted range
          </span>
        )}
        {today !== null && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-ink" /> {label}
          </span>
        )}
      </p>
    </div>
  );
}

