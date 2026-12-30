import clsx from 'clsx';
import { money } from '../logic/format';
import type { Currency } from '../logic/types';

export interface StripRow {
  label: string;
  low: number;
  high: number;
  best: number;
}

/** Round steps for the axis, so it reads $0, $50, $100. */
function niceTicks(from: number, to: number): number[] {
  const raw = (to - from) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const first = Math.ceil(from / step) * step;
  return Array.from({ length: 8 }, (_, i) => first + i * step).filter((t) => t <= to);
}

/**
 * The accepted range on one price line, with the price that was picked. The first row is every buyer.
 * More rows show company sizes on the same line, so they can be compared by eye.
 */
export function RangeStrip({ rows, price, today, currency, className }: { rows: StripRow[]; price: number; today?: number | null; currency: Currency; className?: string }) {
  if (!rows.length) return null;
  const all = [...rows.flatMap((r) => [r.low, r.high]), price, ...(today ? [today] : [])];
  const span = Math.max(...all) - Math.min(...all) || Math.max(...all);
  const lo = Math.max(0, Math.min(...all) - span * 0.35);
  const hi = Math.max(...all) + span * 0.3;
  const share = (v: number) => (v - lo) / (hi - lo);
  const at = (v: number) => `${share(v) * 100}%`;
  const m = (v: number) => money(v, currency, v < 10 && v % 1 !== 0 ? 2 : 0);
  const showToday = !!today && today !== price;
  const [main, ...rest] = rows;

  return (
    <figure className={clsx('print-exact', className)}>
      <figcaption className="sr-only">
        {main.label}: {m(main.low)} to {m(main.high)} is accepted, {m(price)} is the price here{showToday ? `, ${m(today!)} is the price today` : ''}.
        {rest.map((r) => ` ${r.label}: ${m(r.low)} to ${m(r.high)}, fewest objections at ${m(r.best)}.`)}
      </figcaption>
      <div aria-hidden>
        <div className="relative h-8">
          <span className="absolute bottom-1 -translate-x-1/2 text-[17px] font-semibold tabular" style={{ left: at(price) }}>
            {m(price)}
          </span>
        </div>
        <div className="relative h-9">
          <div className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
          <div className="absolute inset-y-0 rounded-[4px] bg-vial" style={{ left: at(main.low), right: `calc(100% - ${at(main.high)})` }} />
          <span className="absolute top-1/2 -translate-x-full -translate-y-1/2 bg-surface pr-2 pl-1 text-[13.5px] text-ink-2 tabular" style={{ left: at(main.low) }}>
            {m(main.low)}
          </span>
          <span className="absolute top-1/2 -translate-y-1/2 bg-surface pr-1 pl-2 text-[13.5px] text-ink-2 tabular" style={{ left: at(main.high) }}>
            {m(main.high)}
          </span>
          <div className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full bg-ink" style={{ left: at(price) }} />
          {showToday && <div className="absolute -top-1 -bottom-1 w-0 border-l-2 border-dashed border-ink" style={{ left: at(today!) }} />}
        </div>
        {showToday && (
          <div className="relative h-7">
            <span className="absolute top-1.5 -translate-x-1/2 text-[13px] whitespace-nowrap text-ink-2 tabular" style={{ left: at(today!) }}>
              {m(today!)} today
            </span>
          </div>
        )}
        {rest.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            {rest.map((r) => (
              <div key={r.label}>
                <div className="text-[13px] text-muted">
                  {r.label} <span className="tabular">{m(r.low)} to {m(r.high)}</span>
                </div>
                <div className="relative mt-1 h-3.5">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-line" />
                  <div className="absolute inset-y-0 rounded-[3px] bg-vial" style={{ left: at(r.low), right: `calc(100% - ${at(r.high)})` }} />
                  <div className="absolute -top-0.5 -bottom-0.5 w-[2px] -translate-x-1/2 bg-ink/70" style={{ left: at(r.best) }} />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="relative mt-3 h-5 border-t border-line-strong">
          {/* A label right at an edge would stick out, and be cut off on paper. */}
          {niceTicks(lo, hi).filter((t) => share(t) > 0.05 && share(t) < 0.95).map((t) => (
            <span key={t} className="absolute top-1.5 -translate-x-1/2 text-[12px] text-muted tabular" style={{ left: at(t) }}>
              {m(t)}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}
