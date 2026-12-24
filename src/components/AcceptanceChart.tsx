import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money } from '../logic/format';
import type { Currency } from '../logic/types';
import type { VWResult } from '../logic/vanWestendorp';

const share = (v: number) => `${Math.round(v)}%`;

/**
 * The result in one line: at each price, the share of buyers who find it neither too cheap nor too
 * expensive. Nobody can say both about one price, so that share is what is left after taking off each.
 */
export function AcceptanceChart({ r, currency, height = 340 }: { r: VWResult; currency: Currency; height?: number }) {
  // Past the point where nearly everyone walks away the line is flat, so the chart stops there.
  const { lo, hi, ticks } = useMemo(() => {
    const tail = r.points.find((p) => p.price > (r.pme ?? 0) && 1 - p.tooCheap - p.tooExpensive < 0.03);
    const end = Math.min(r.domain[1], tail?.price ?? r.domain[1], (r.pme ?? 0) * 1.9);
    // Round steps, so the axis reads $0, $50, $100 and not $17, $67, $117.
    const raw = (end - r.domain[0]) / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    const from = Math.floor(r.domain[0] / step) * step;
    const steps = Array.from({ length: 12 }, (_, i) => from + i * step).filter((t) => t <= end);
    return { lo: from, hi: end, ticks: steps };
  }, [r]);
  const data = useMemo(
    () =>
      r.points
        .filter((p) => p.price <= hi)
        .map((p) => ({ price: p.price, ok: Math.max(0, 1 - p.tooCheap - p.tooExpensive) * 100, cheap: p.tooCheap * 100, dear: p.tooExpensive * 100 })),
    [r, hi],
  );
  if (r.pmc === null || r.pme === null || r.opp === null) return null;
  const at = data.find((p) => p.price >= r.opp!) ?? data[0];

  return (
    <figure>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer>
          <LineChart accessibilityLayer data={data} margin={{ top: 30, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="#e4ebe7" vertical={false} />
            <ReferenceArea x1={r.pmc} x2={r.pme} fill="#b9e769" fillOpacity={0.6} stroke="none" ifOverflow="hidden" />
            <XAxis
              dataKey="price"
              type="number"
              domain={[lo, hi]}
              tickFormatter={(v) => money(v, currency)}
              tick={{ fontSize: 12, fill: '#50635a' }}
              tickLine={false}
              axisLine={{ stroke: '#b9c7bf' }}
              ticks={ticks}
            />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: '#50635a' }} tickLine={false} axisLine={false} width={42} />
            <Tooltip
              cursor={{ stroke: '#10231c', strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <div className="rounded-[10px] border border-line-strong bg-surface px-3.5 py-2.5 text-[13px] text-ink">
                    <div className="text-[16px] font-semibold tabular">{money(d.price, currency)}</div>
                    <div className="mt-1 font-medium tabular">{share(d.ok)} would accept it</div>
                    <div className="mt-1 flex items-center gap-1.5 text-muted tabular">
                      <span className="h-2 w-2 rounded-full bg-cheap" /> {share(d.cheap)} say too cheap
                    </div>
                    <div className="flex items-center gap-1.5 text-muted tabular">
                      <span className="h-2 w-2 rounded-full bg-dear" /> {share(d.dear)} say too expensive
                    </div>
                  </div>
                );
              }}
            />
            <ReferenceLine x={r.pmc} stroke="#10231c" label={{ value: money(r.pmc, currency), position: 'top', fontSize: 14, fontWeight: 600, fill: '#10231c' }} />
            <ReferenceLine x={r.pme} stroke="#10231c" label={{ value: money(r.pme, currency), position: 'top', fontSize: 14, fontWeight: 600, fill: '#10231c' }} />
            <Line dataKey="ok" name="Would accept" stroke="#14532d" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            <ReferenceDot
              x={at.price}
              y={at.ok}
              r={6}
              fill="#14532d"
              stroke="#fff"
              strokeWidth={2}
              label={{ value: money(r.opp, currency), position: 'bottom', offset: 12, fontSize: 14, fontWeight: 600, fill: '#10231c' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-2">
          <span className="h-3 w-5 rounded-[3px] bg-vial" aria-hidden /> Accepted range
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-pine" aria-hidden /> Start price
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 bg-pine" aria-hidden /> Buyers who find the price neither too cheap nor too expensive
        </span>
      </figcaption>
    </figure>
  );
}
