import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { seedStudies } from '../../data/seed';
import { computeVW, trimOutliers, type VWPoint, type VWResult } from '../../logic/vanWestendorp';

const W = 720;
const H = 380;
const PAD = { l: 44, r: 20, t: 26, b: 44 };
const LO = 20;
const HI = 170;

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

export interface HammerReading {
  price: number;
  tooCheap: number;
  tooExpensive: number;
  zone: 'below' | 'within' | 'above';
  nearOptimal: boolean;
}

/**
 * The live plate: Van Westendorp curves from the sample study with a hammer
 * the visitor drags along the price axis. Reports the reading upward.
 */
export function HammerFigure({ onReading, className }: { onReading?: (r: HammerReading) => void; className?: string }) {
  const vw = useSampleVW();
  const pts = useMemo(() => vw.points.filter((p) => p.price >= LO && p.price <= HI), [vw]);
  const x = useCallback((price: number) => PAD.l + ((price - LO) / (HI - LO)) * (W - PAD.l - PAD.r), []);
  const y = useCallback((share: number) => PAD.t + (1 - share) * (H - PAD.t - PAD.b), []);
  const [price, setPrice] = useState(() => Math.round(vw.opp ?? 75) + 14);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const pmc = vw.pmc ?? 0;
  const pme = vw.pme ?? 0;
  const opp = vw.opp ?? 0;

  const reading = useMemo<HammerReading>(() => {
    const p = nearest(pts, price);
    return {
      price,
      tooCheap: p.tooCheap,
      tooExpensive: p.tooExpensive,
      zone: price < pmc ? 'below' : price > pme ? 'above' : 'within',
      nearOptimal: Math.abs(price - opp) <= 4,
    };
  }, [pts, price, pmc, pme, opp]);

  useEffect(() => {
    onReading?.(reading);
  }, [reading, onReading]);

  const path = (f: keyof VWPoint) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.price).toFixed(1)},${y(p[f] as number).toFixed(1)}`).join('');

  const fromPointer = (e: PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const v = LO + ((sx - PAD.l) / (W - PAD.l - PAD.r)) * (HI - LO);
    setPrice(Math.round(Math.min(HI - 5, Math.max(LO + 5, v))));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setPrice((p) => Math.min(HI - 5, p + step));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setPrice((p) => Math.max(LO + 5, p - step));
    else if (e.key === 'Home') setPrice(Math.round(pmc));
    else if (e.key === 'End') setPrice(Math.round(pme));
    else return;
    e.preventDefault();
  };

  const within = reading.zone === 'within';
  const hx = x(price);
  const ticks = [25, 50, 75, 100, 125, 150];

  return (
    <div
      className={clsx('relative rounded-[2px] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gilt-deep', className)}
      tabIndex={0}
      role="slider"
      aria-label="Hammer price. Use arrow keys to move, Shift for steps of ten."
      aria-valuemin={LO + 5}
      aria-valuemax={HI - 5}
      aria-valuenow={price}
      aria-valuetext={`$${price}, ${within ? 'within' : reading.zone === 'below' ? 'below' : 'above'} the estimate`}
      onKeyDown={onKey}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={clsx('block h-auto w-full touch-none', dragging ? 'cursor-grabbing' : 'cursor-ew-resize')}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging && fromPointer(e)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        aria-hidden
      >
        {/* estimate band */}
        <rect
          x={x(pmc)}
          y={PAD.t}
          width={x(pme) - x(pmc)}
          height={H - PAD.t - PAD.b}
          className="transition-[fill] duration-300"
          fill={within ? '#f6e3a8' : '#fbf4df'}
        />
        <line x1={x(pmc)} x2={x(pmc)} y1={PAD.t} y2={H - PAD.b} stroke="#d6a73c" strokeWidth="1.25" />
        <line x1={x(pme)} x2={x(pme)} y1={PAD.t} y2={H - PAD.b} stroke="#d6a73c" strokeWidth="1.25" />
        <text x={(x(pmc) + x(pme)) / 2} y={PAD.t - 9} textAnchor="middle" className="fill-gilt-deep font-serif text-[13px] italic">
          Estimate ${Math.round(pmc)}–{Math.round(pme)}
        </text>

        {/* grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((s) => (
          <g key={s}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(s)} y2={y(s)} stroke="#e1e4ea" strokeWidth="1" />
            <text x={PAD.l - 8} y={y(s) + 4} textAnchor="end" className="fill-faint text-[11px] tabular">
              {s * 100}%
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={H - PAD.b + 20} textAnchor="middle" className="fill-faint text-[11px] tabular">
            ${t}
          </text>
        ))}
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-faint font-serif text-[11.5px] italic">
          monthly price, sample study (n = {vw.n})
        </text>

        {/* curves: too cheap / too expensive heavy, cheap / expensive light */}
        <path d={path('cheap')} fill="none" stroke="#86a4c6" strokeWidth="1.25" strokeDasharray="4 4" />
        <path d={path('expensive')} fill="none" stroke="#86a4c6" strokeWidth="1.25" strokeDasharray="4 4" />
        <path d={path('tooCheap')} fill="none" stroke="#132e4c" strokeWidth="2.25" />
        <path d={path('tooExpensive')} fill="none" stroke="#132e4c" strokeWidth="2.25" strokeDasharray="10 5" />
        <text x={x(LO + 4)} y={y(nearest(pts, LO + 4).tooCheap) - 8} className="fill-brand-800 font-serif text-[12.5px]">
          too cheap
        </text>
        <text x={x(HI - 4)} y={y(nearest(pts, HI - 4).tooExpensive) - 8} textAnchor="end" className="fill-brand-800 font-serif text-[12.5px]">
          too expensive
        </text>

        {/* optimal price point */}
        <g transform={`translate(${x(opp)},${y(nearest(pts, opp).tooCheap)})`}>
          <rect x="-4.5" y="-4.5" width="9" height="9" transform="rotate(45)" fill="#fff" stroke="#132e4c" strokeWidth="1.5" />
        </g>

        {/* hammer */}
        <g style={{ transform: `translateX(${hx}px)`, transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.23,1,0.32,1)' }}>
          <line x1="0" x2="0" y1={PAD.t} y2={H - PAD.b} stroke="#0f1724" strokeWidth="1.25" />
          <circle cx="0" cy={y(reading.tooCheap)} r="4" fill="#0f1724" />
          <circle cx="0" cy={y(reading.tooExpensive)} r="4" fill="#fff" stroke="#0f1724" strokeWidth="1.5" />
          <g transform={`translate(0,${H - PAD.b})`}>
            <rect x="-30" y="2" width="60" height="22" rx="2" fill={within ? '#d6a73c' : '#0f1724'} className="transition-[fill] duration-300" />
            <text x="0" y="17.5" textAnchor="middle" className={clsx('text-[12.5px] font-semibold tabular', within ? 'fill-brand-950' : 'fill-white')}>
              ${price}
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
}
