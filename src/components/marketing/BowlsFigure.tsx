import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { seedStudies } from '../../data/seed';
import { money } from '../../logic/format';
import { computeVW, trimOutliers, type VWPoint, type VWResult } from '../../logic/vanWestendorp';

export function useSampleVW(): VWResult {
  return useMemo(() => {
    const study = seedStudies()[0];
    return computeVW(trimOutliers(study.responses).kept);
  }, []);
}

function nearest(points: VWPoint[], price: number): VWPoint {
  let best = points[0];
  for (const p of points) if (Math.abs(p.price - price) < Math.abs(best.price - price)) best = p;
  return best;
}

type Zone = 'cold' | 'right' | 'hot';

function Bowl({ zone, active }: { zone: Zone; active: boolean }) {
  const c = {
    cold: { rim: '#c9d9ff', body: '#3b6fe0', steam: 'none' },
    right: { rim: '#fff3c4', body: '#f2a900', steam: '#1b1a33' },
    hot: { rim: '#ffc2ae', body: '#e2401c', steam: '#1b1a33' },
  }[zone];
  return (
    <svg viewBox="0 0 160 100" className="h-auto w-full max-w-[170px]" aria-hidden>
      {zone === 'cold' ? (
        <path d="M44 16l6 9M68 10l3 10M92 10l-3 10M116 16l-6 9" stroke="#3b6fe0" strokeWidth="3" strokeLinecap="round" opacity={active ? 1 : 0.5} />
      ) : (
        <g stroke={c.steam} strokeWidth="2.6" fill="none" strokeLinecap="round" className={active ? 'steam' : ''} opacity={active ? 1 : 0.35}>
          <path d={zone === 'hot' ? 'M56 24c7-8-4-11 2-20M80 24c7-8-4-11 2-20M104 24c7-8-4-11 2-20' : 'M62 22c5-6 5-10 0-15M82 22c5-6 5-10 0-15M102 22c5-6 5-10 0-15'} />
        </g>
      )}
      <ellipse cx="80" cy="36" rx="72" ry="13" fill={c.rim} />
      <path d="M8 36h144c0 34-32 60-72 60S8 70 8 36z" fill={c.body} />
    </svg>
  );
}

/**
 * The live hero: three bowls over a price-temperature bar built from the sample
 * study's Van Westendorp curves (simulated responses). Visitors drag the spoon (a native range
 * input) and the bowl that fits the price lifts.
 */
export function BowlsFigure() {
  const vw = useSampleVW();
  const pmc = Math.round(vw.pmc ?? 0);
  const pme = Math.round(vw.pme ?? 0);
  const opp = Math.round(vw.opp ?? (pmc + pme) / 2);
  const lo = Math.max(1, Math.round(pmc * 0.35));
  const hi = Math.round(pme * 1.9);
  const pts = useMemo(() => vw.points.filter((p) => p.price >= lo && p.price <= hi), [vw, lo, hi]);
  const [price, setPrice] = useState(() => Math.round(pme * 1.35));
  const [touched, setTouched] = useState(false);

  // A gentle demo: the spoon slides into the bowl that's just right, once, until someone touches it.
  useEffect(() => {
    if (touched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setTimeout(() => setPrice(opp), 1400);
    return () => window.clearTimeout(id);
  }, [touched, opp]);

  const p = nearest(pts, price);
  const zone: Zone = price < pmc ? 'cold' : price > pme ? 'hot' : 'right';
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const verdict =
    zone === 'cold'
      ? `Too cheap. ${Math.round(p.tooCheap * 100)}% of buyers would doubt the quality.`
      : zone === 'hot'
        ? `Too steep. ${Math.round(p.tooExpensive * 100)}% of buyers would walk away.`
        : Math.abs(price - opp) <= 3
          ? 'Just right. This is where the fewest buyers object.'
          : 'Just right. Inside the band buyers accept.';
  const ticks = Array.from({ length: 6 }, (_, i) => Math.round(lo + ((hi - lo) * i) / 5));

  return (
    <div>
      <div className="grid grid-cols-3 items-end gap-3 sm:gap-6">
        {(
          [
            ['cold', 'Too cheap', `under ${money(pmc)}`],
            ['right', 'Just right', `${money(pmc)}–${money(pme).replace('$', '')}`],
            ['hot', 'Too steep', `over ${money(pme)}`],
          ] as [Zone, string, string][]
        ).map(([z, label, range]) => {
          const on = z === zone;
          return (
            <div
              key={z}
              className={clsx(
                'flex flex-col items-center rounded-[28px] px-2 pt-5 pb-4 text-center transition-[transform,background-color,box-shadow] duration-300 ease-[var(--ease-out)] sm:px-4',
                on ? '-translate-y-2 border-[3px] border-ink bg-canvas shadow-[0_8px_0_#1b1a33]' : 'border-[3px] border-transparent',
              )}
            >
              <Bowl zone={z} active={on} />
              <div className={clsx('mt-2 font-display text-[18px] font-extrabold sm:text-[22px]', on ? 'text-ink' : 'text-ink/70')}>{label}</div>
              <div className="text-[13px] font-medium text-ink/80 tabular sm:text-[14px]">{range}</div>
            </div>
          );
        })}
      </div>

      <div className="mt-8">
        <div className="relative">
          <div
            className="h-6 rounded-full border-[3px] border-ink"
            style={{
              background: `linear-gradient(90deg, #3b6fe0 0%, #9db8f5 ${pct(pmc) - 4}%, #ffd447 ${pct(pmc)}%, #ffd447 ${pct(pme)}%, #ff9b7d ${pct(pme) + 4}%, #e2401c 100%)`,
            }}
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -top-2.5 -bottom-2.5 rounded-[12px] border-[3px] border-dashed border-ink"
            style={{ left: `${pct(pmc)}%`, width: `${pct(pme) - pct(pmc)}%` }}
            aria-hidden
          />
          <label htmlFor="spoon" className="sr-only">
            Try a price for the sample product
          </label>
          <input
            id="spoon"
            type="range"
            min={lo}
            max={hi}
            step={1}
            value={price}
            onChange={(e) => {
              setTouched(true);
              setPrice(Number(e.target.value));
            }}
            aria-valuetext={`${money(price)}: ${verdict}`}
            className="gl-spoon absolute inset-x-0 -top-2 h-10 w-full"
          />
        </div>
        <div className="mt-3 flex justify-between text-[13px] font-semibold text-ink/80 tabular" aria-hidden>
          {ticks.map((t) => (
            <span key={t}>{money(t)}</span>
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1 text-center">
        <span className="font-display text-[44px] leading-none font-extrabold tracking-[-0.03em] tabular">{money(price)}</span>
        <p aria-live="polite" className="text-[17px] font-medium">
          {verdict}
        </p>
      </div>
      <p className="mt-2 text-center text-[13px] text-ink/75">Drag the spoon. Curves from the sample study: 211 simulated responses pricing Tidepool Pro.</p>
    </div>
  );
}
