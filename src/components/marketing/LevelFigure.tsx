import { useEffect, useMemo, useRef, useState } from 'react';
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

const share = (v: number) => `${Math.round(v * 100)}%`;

/** A price line from the sample study. The slider is a native range input, so it works by mouse, touch and keyboard. */
export function LevelFigure() {
  const vw = useSampleVW();
  const pmc = Math.round(vw.pmc ?? 0);
  const pme = Math.round(vw.pme ?? 0);
  const opp = Math.round(vw.opp ?? (pmc + pme) / 2);
  const lo = Math.max(1, Math.round(pmc * 0.35));
  const hi = Math.round(pme * 1.6);
  const [price, setPrice] = useState(() => Math.round(pme * 1.3));
  const touched = useRef(false);

  // Shows once that the line can be dragged: the price slides to the one with the fewest objections.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = Math.round(pme * 1.3);
    let frame = 0;
    const id = window.setTimeout(() => {
      const t0 = performance.now();
      const step = (now: number) => {
        if (touched.current) return;
        const t = Math.min(1, (now - t0) / 900);
        setPrice(Math.round(from + (opp - from) * (1 - Math.pow(1 - t, 3))));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      if (!touched.current) frame = requestAnimationFrame(step);
    }, 1200);
    return () => {
      window.clearTimeout(id);
      cancelAnimationFrame(frame);
    };
  }, [opp, pme]);

  const p = nearest(vw.points, price);
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const verdict =
    price < pmc
      ? 'Too cheap: buyers doubt the quality'
      : price > pme
        ? `Too expensive: ${share(p.tooExpensive)} would walk away`
        : price === opp
          ? 'In range: the fewest buyers object here'
          : 'In range';

  const stats = (show: string) => (
    <dl className={`gap-8 text-[14px] ${show}`} aria-hidden>
      {[
        ['Too cheap', p.tooCheap, 'bg-cheap'],
        ['Too expensive', p.tooExpensive, 'bg-dear'],
      ].map(([label, v, dot]) => (
        <div key={label as string}>
          <dt className="flex items-center gap-1.5 text-muted">
            <span className={`h-2 w-2 rounded-full ${dot}`} />
            {label}
          </dt>
          <dd className="mt-0.5 text-[20px] font-semibold tabular">{share(v as number)}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <figure className="rounded-[10px] border border-line bg-surface p-5 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
          <label htmlFor="try-price" className="text-[14px] text-muted">
            Try a price for a sample product, per month
          </label>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4">
            <span className="min-w-[2.2ch] font-display text-[52px] leading-none tabular md:text-[64px]">{money(price)}</span>
            <span className="text-[17px] font-semibold md:text-[19px]">{verdict}</span>
          </div>
        </div>
        {stats('hidden sm:flex')}
      </div>

      <div className="relative mt-7 mx-[15px]">
        <div className="absolute inset-y-0 -inset-x-[15px] rounded-[10px] border border-line-strong bg-canvas" aria-hidden />
        <div className="absolute inset-y-0 border-x-2 border-ink bg-vial" style={{ left: `${pct(pmc)}%`, width: `${pct(pme) - pct(pmc)}%` }} aria-hidden />
        <input
          id="try-price"
          type="range"
          min={lo}
          max={hi}
          step={1}
          value={price}
          onPointerDown={() => (touched.current = true)}
          onKeyDown={() => (touched.current = true)}
          onChange={(e) => {
            touched.current = true;
            setPrice(Number(e.target.value));
          }}
          aria-valuetext={`${money(price)}. ${verdict}`}
          className="gl-bubble relative -mx-[15px] block h-[60px] w-[calc(100%+30px)]"
        />
      </div>
      <div className="relative mx-[15px] mt-2 h-[42px] text-[13px] leading-tight" aria-hidden>
        <span className="absolute -left-[15px] hidden text-muted sm:block">Too cheap</span>
        <span className="absolute top-0 font-semibold tabular" style={{ left: `${pct(pmc)}%` }}>
          {money(pmc)}
        </span>
        <span className="absolute top-0 text-center font-semibold" style={{ left: `${pct(pmc)}%`, width: `${pct(pme) - pct(pmc)}%` }}>
          <span className="hidden sm:inline">Accepted range</span>
        </span>
        <span className="absolute top-0 -translate-x-full font-semibold tabular" style={{ left: `${pct(pme)}%` }}>
          {money(pme)}
        </span>
        <span className="absolute top-[20px] w-full text-center font-semibold sm:hidden">Green is the accepted range</span>
        <span className="absolute -right-[15px] hidden text-muted sm:block">Too expensive</span>
      </div>
      {stats('mt-5 mb-4 flex sm:hidden')}
      <figcaption className="text-[13.5px] text-muted">Drag to try a price. Sample data, {vw.n} simulated answers.</figcaption>
    </figure>
  );
}
