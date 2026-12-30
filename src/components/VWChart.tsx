import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { money, niceTicks, typedPrice } from '../logic/format';
import type { Currency } from '../logic/types';
import type { VWResult } from '../logic/vanWestendorp';

export const VW_COLORS = {
  tooCheap: '#3e6fb0',
  notCheap: '#7f9dcb',
  notExpensive: '#d08a74',
  tooExpensive: '#b84526',
};

interface Props {
  r: VWResult;
  currency: Currency;
  height?: number;
}

/** The four crossings, numbered on the chart and explained in the list beside it. */
function PointNumber({ viewBox, n }: { viewBox?: { x?: number; y?: number; width?: number; height?: number }; n: number }) {
  if (!viewBox) return null;
  const x = (viewBox.x ?? 0) + (viewBox.width ?? 0) / 2;
  const y = (viewBox.y ?? 0) + (viewBox.height ?? 0) / 2;
  return (
    <g>
      <circle cx={x} cy={y} r={10} fill="#10231c" stroke="white" strokeWidth={2} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="white">
        {n}
      </text>
    </g>
  );
}

export function VWChart({ r, currency, height = 400 }: Props) {
  const data = r.points.map((p) => ({
    price: p.price,
    tooCheap: p.tooCheap * 100,
    notCheap: p.notCheap * 100,
    notExpensive: p.notExpensive * 100,
    tooExpensive: p.tooExpensive * 100,
  }));
  const yAt = (price: number, key: 'tooCheap' | 'notCheap' | 'notExpensive' | 'tooExpensive') => {
    const i = r.points.findIndex((p) => p.price >= price);
    const p = r.points[Math.max(0, i)];
    return p ? (p[key] as number) * 100 : 0;
  };
  const points = [
    { n: 1, price: r.pmc, y: r.pmc !== null ? yAt(r.pmc, 'tooCheap') : 0 },
    { n: 2, price: r.opp, y: r.opp !== null ? yAt(r.opp, 'tooCheap') : 0 },
    { n: 3, price: r.ipp, y: r.ipp !== null ? yAt(r.ipp, 'notCheap') : 0 },
    { n: 4, price: r.pme, y: r.pme !== null ? yAt(r.pme, 'tooExpensive') : 0 },
  ];

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <LineChart accessibilityLayer data={data} margin={{ top: 12, right: 20, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="#e4ebe7" vertical={false} />
          <XAxis
            dataKey="price"
            type="number"
            domain={[Math.floor(r.domain[0]), Math.ceil(r.domain[1])]}
            tickFormatter={(v) => typedPrice(v, currency)}
            tick={{ fontSize: 11.5, fill: '#50635a' }}
            tickLine={false}
            axisLine={{ stroke: '#b9c7bf' }}
            ticks={niceTicks(Math.floor(r.domain[0]), Math.ceil(r.domain[1]), 6)}
            tickMargin={10}
            height={38}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={{ fontSize: 11.5, fill: '#50635a' }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          {r.pmc !== null && r.pme !== null && (
            <ReferenceArea
              x1={r.pmc}
              x2={r.pme}
              fill="#b9e769"
              fillOpacity={0.45}
              stroke="none"
            />
          )}
          <Tooltip
            cursor={{ stroke: '#b9c7bf' }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              // Counted at the price it names, so it agrees with the recommendation.
              const here = r.at(r.near(Number(label)));
              return (
                <div className="rounded-[10px] border border-line bg-surface px-3 py-2 text-[12px] shadow-pop">
                  <div className="mb-1 font-semibold tabular">{money(here.price, currency)}</div>
                  {payload.map((p) => (
                    <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 tabular">
                      <span className="flex items-center gap-1.5 text-muted">
                        <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                        {p.name}
                      </span>
                      <span className="font-medium">{(here[p.dataKey as keyof typeof VW_COLORS] * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              );
            }}
          />
          <Legend
            verticalAlign="bottom"
            iconType="plainline"
            formatter={(v) => <span style={{ color: '#2c4138' }}>{v}</span>}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          <Line dataKey="tooCheap" name="Too cheap" stroke={VW_COLORS.tooCheap} strokeWidth={2.25} dot={false} isAnimationActive={false} />
          <Line dataKey="notCheap" name="Not cheap" stroke={VW_COLORS.notCheap} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          <Line dataKey="notExpensive" name="Not expensive" stroke={VW_COLORS.notExpensive} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          <Line dataKey="tooExpensive" name="Too expensive" stroke={VW_COLORS.tooExpensive} strokeWidth={2.25} dot={false} isAnimationActive={false} />
          {points.map((p) =>
            p.price === null ? null : <ReferenceDot key={p.n} x={p.price} y={p.y} r={10} fill="#10231c" stroke="none" label={<PointNumber n={p.n} />} />,
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
