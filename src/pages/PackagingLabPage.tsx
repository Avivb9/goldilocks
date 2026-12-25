import clsx from 'clsx';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Info,
  LayoutGrid,
  RotateCcw,
  Save,
  Sparkles,
  Table2,
  TriangleAlert,
  Wand2,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, CardHeader, FieldError, Input, Label, Modal, PageHeader, Segmented, Select, Slider, Switch, Textarea } from '../components/ui';
import { FEATURES } from '../data/features';
import { priceSweep, simulate } from '../logic/choiceModel';
import { money, moneyCompact, nicePrice, num, pct, relChange } from '../logic/format';
import { generateInsights, type Insight } from '../logic/insights';
import { SEGMENT_LABEL, SEGMENTS, type Segment, type SegmentMix, type Tier } from '../logic/types';
import { labPrice, sameCurrencyAsLab, studyMoney, studyRange } from '../logic/studyPrice';
import { computeTrimmed, hasEnough, MIN_ANSWERS } from '../logic/vanWestendorp';
import { useOnboarding } from '../store/onboarding';
import { useBaseline, useStore } from '../store/useStore';

export const TIER_COLORS = ['#9cc2ab', '#4b8f68', '#14532d'];

function rebalanceMix(mix: SegmentMix, seg: Segment, value: number): SegmentMix {
  const others = SEGMENTS.filter((s) => s !== seg);
  const rest = 1 - value;
  const otherTotal = others.reduce((s, k) => s + mix[k], 0);
  const next = { ...mix, [seg]: value } as SegmentMix;
  if (otherTotal <= 0) {
    next[others[0]] = rest / 2;
    next[others[1]] = rest / 2;
  } else {
    next[others[0]] = (mix[others[0]] / otherTotal) * rest;
    next[others[1]] = rest - next[others[0]];
  }
  return next;
}

function sameTiers(a: Tier[], b: Tier[]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function PackagingLabPage() {
  const lab = useStore((s) => s.lab);
  const scenarios = useStore((s) => s.scenarios);
  const updateTier = useStore((s) => s.updateTier);
  const completeGuide = useOnboarding((s) => s.complete);
  const toggleFeature = useStore((s) => s.toggleFeature);
  const setAssumptions = useStore((s) => s.setAssumptions);
  const selectTier = useStore((s) => s.selectTier);
  const resetLab = useStore((s) => s.resetLab);
  const loadScenario = useStore((s) => s.loadScenario);
  const toast = useStore((s) => s.toast);
  const baseline = useBaseline();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'cards' | 'matrix'>('cards');
  const [saveOpen, setSaveOpen] = useState(false);
  const [prefillOpen, setPrefillOpen] = useState<string | null>(null);

  useEffect(() => {
    if (params.get('save')) setSaveOpen(true);
    const p = params.get('prefill');
    if (p) setPrefillOpen(p);
    if (params.get('save') || p) setParams({}, { replace: true });
  }, [params, setParams]);

  const { tiers, assumptions: a } = lab;
  const selectedIndex = Math.max(0, tiers.findIndex((t) => t.id === lab.selectedTierId));

  const baseResult = useMemo(() => simulate(baseline.tiers, baseline.assumptions), [baseline]);
  const result = useMemo(() => simulate(tiers, a, undefined, baseResult.choices, baseline.tiers), [tiers, a, baseResult, baseline]);

  const deferredTiers = useDeferredValue(tiers);
  const deferredA = useDeferredValue(a);
  const sweep = useMemo(() => priceSweep(deferredTiers, selectedIndex, deferredA), [deferredTiers, deferredA, selectedIndex]);
  const deferredResult = useDeferredValue(result);
  const insights = useMemo(
    () =>
      generateInsights({
        tiers: deferredTiers,
        assumptions: deferredA,
        result: deferredResult,
        baselineTiers: baseline.tiers,
        baselineResult: baseResult,
        selectedIndex,
        sweep,
      }),
    [deferredTiers, deferredA, deferredResult, baseline, baseResult, selectedIndex, sweep],
  );

  // Where the best price sits on the chart, 0 to 1, so its label never runs off the edge.
  const firstPrice = sweep.points[0].price;
  const bestSpot = (sweep.optimum.price - firstPrice) / Math.max(1, sweep.points[sweep.points.length - 1].price - firstPrice);

  const loaded = scenarios.find((s) => s.id === lab.loadedScenarioId);
  const moved = !!loaded && tiers.some((t, i) => t.price !== loaded.tiers[i]?.price);
  useEffect(() => {
    if (moved) completeGuide('lab');
  }, [moved, completeGuide]);
  const dirty = !loaded || !sameTiers(loaded.tiers, tiers) || JSON.stringify(loaded.assumptions) !== JSON.stringify(a);

  const mixData = [
    ...SEGMENTS.map((s) => ({
      name: SEGMENT_LABEL[s],
      ...Object.fromEntries(result.tiers.map((t) => [t.name, Math.round(t.bySeg[s] * 10) / 10])),
    })),
    { name: 'All', ...Object.fromEntries(result.tiers.map((t) => [t.name, Math.round(t.customers * 10) / 10])) },
  ];

  const sel = tiers[selectedIndex];

  return (
    <div>
      <PageHeader
        title="Packaging lab"
        description="Change plan prices, seat limits and features, and see what 2,000 simulated buyers would do. This is an example market, not your customers."
        actions={
          <>
            <Button icon={<Wand2 size={15} />} onClick={() => setPrefillOpen('pick')}>
              Prefill from study
            </Button>
            <Button icon={<RotateCcw size={14} />} onClick={() => { resetLab(); toast(`Reset to ${baseline.name}`, 'info'); }}>
              Reset
            </Button>
            <Button variant="primary" icon={<Save size={15} />} onClick={() => setSaveOpen(true)}>
              Save as scenario
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px]">
        <label htmlFor="lab-source" className="text-muted">Working from</label>
        <Select
          id="lab-source"
          className="h-8 w-60"
          value={lab.loadedScenarioId ?? ''}
          onChange={(e) => {
            if (!e.target.value) return;
            loadScenario(e.target.value);
            toast(`Loaded "${scenarios.find((s) => s.id === e.target.value)?.name}"`, 'info');
          }}
        >
          {!loaded && <option value="">Unsaved setup</option>}
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.isBaseline ? ' (baseline)' : ''}
            </option>
          ))}
        </Select>
        {dirty ? <Badge tone="active">Unsaved changes</Badge> : <Badge tone="green"><Check size={11} /> Saved</Badge>}
        <span className="text-[12.5px] text-muted sm:ml-auto">Compared with “{baseline.name}”, your baseline</span>
      </div>

      {/* KPI strip */}
      <Card className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 p-5 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="New customers a month" value={num(result.customers)} delta={relChange(result.customers, baseResult.customers)} />
        <Kpi label="Trial conversion" value={pct(result.conversion)} delta={relChange(result.conversion, baseResult.conversion)} />
        <Kpi label="New monthly revenue" value={money(result.mrr)} delta={relChange(result.mrr, baseResult.mrr)} strong />
        <Kpi label="Revenue per customer" value={money(result.arpa)} delta={relChange(result.arpa, baseResult.arpa)} />
        <Kpi
          label="Money left on the table"
          value={money(result.leftOnTable.mrr)}
          sub={`${num(result.leftOnTable.customers)} customers would pay 20% more`}
          delta={relChange(result.leftOnTable.mrr, baseResult.leftOnTable.mrr)}
          invert
        />
        <Kpi
          label="Moved to a cheaper plan"
          value={num(result.cannibalization.customers)}
          sub={result.cannibalization.customers > 0.5 ? `costs ${money(Math.abs(result.cannibalization.mrr))} a month vs baseline` : 'vs baseline'}
        />
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1fr_280px] min-[87.5rem]:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <div className="flex items-center justify-between">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'cards', label: <span className="flex items-center gap-1.5"><LayoutGrid size={14} /> Plans</span> },
                { value: 'matrix', label: <span className="flex items-center gap-1.5"><Table2 size={14} /> Feature table</span> },
              ]}
            />
            <span className="text-[12px] text-faint">Select a plan to chart its price</span>
          </div>

          {view === 'cards' ? (
            <div className="grid gap-4 lg:grid-cols-3 xl:gap-3 min-[87.5rem]:gap-4">
              {tiers.map((t, i) => (
                <TierCard
                  key={t.id}
                  tier={t}
                  base={baseline.tiers[i]}
                  color={TIER_COLORS[i]}
                  selected={i === selectedIndex}
                  stats={result.tiers[i]}
                  onSelect={() => selectTier(t.id)}
                  onChange={(patch) => updateTier(t.id, patch)}
                  onToggle={(f) => toggleFeature(t.id, f)}
                />
              ))}
            </div>
          ) : (
            <Card pad={false} className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className="px-4 py-3 text-left font-medium text-muted">Feature</th>
                    {tiers.map((t, i) => (
                      <th key={t.id} className={clsx('px-4 py-3 text-center', i === selectedIndex && 'bg-brand-50/60')}>
                        <button onClick={() => selectTier(t.id)} className="font-semibold text-ink">
                          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: TIER_COLORS[i] }} />
                          {t.name}
                        </button>
                        <div className="text-[12px] font-normal text-muted tabular">
                          {money(t.price)}/mo · {t.seatLimit ?? 'unlimited'} seats
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {FEATURES.map((f) => (
                    <tr key={f.id} className="border-b border-line/70 last:border-0 hover:bg-canvas">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-ink-2">{f.name}</div>
                        <div className="text-[11.5px] text-faint">
                          Must-have for {pct(f.mustHave.ent, 0)} of Enterprise, {pct(f.mustHave.mid, 0)} of Mid-market
                        </div>
                      </td>
                      {tiers.map((t, i) => {
                        const on = t.features.includes(f.id);
                        const was = baseline.tiers[i]?.features.includes(f.id);
                        return (
                          <td key={t.id} className={clsx('px-4 py-2.5 text-center', i === selectedIndex && 'bg-brand-50/40')}>
                            <button
                              aria-label={`${on ? 'Remove' : 'Add'} ${f.name} ${on ? 'from' : 'to'} ${t.name}`}
                              aria-pressed={on}
                              onClick={() => toggleFeature(t.id, f.id)}
                              className={clsx(
                                'relative mx-auto flex h-6 w-6 items-center justify-center rounded-[10px] border transition-colors',
                                on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong bg-surface text-transparent hover:border-brand-400',
                              )}
                            >
                              <Check size={14} />
                              {on !== was && <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-pine ring-2 ring-surface" title="Changed from baseline" />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Who buys which plan" subtitle="New customers a month, by company size" />
              <div className="h-[250px]">
                <ResponsiveContainer>
                  <BarChart data={mixData} layout="vertical" margin={{ left: 8, right: 16, top: 0, bottom: 0 }} barCategoryGap={10}>
                    <CartesianGrid horizontal={false} stroke="#e3eae6" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#50635a' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={82} tick={{ fontSize: 12, fill: '#2c4138' }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: '#eaf0ec' }} contentStyle={{ borderRadius: 8, border: '1px solid #d5ded9', fontSize: 12 }} formatter={(v: number) => num(v, 1)} />

                    {tiers.map((t, i) => (
                      <Bar key={t.id} dataKey={t.name} stackId="a" fill={TIER_COLORS[i]} stroke="#ffffff" strokeWidth={1} radius={i === tiers.length - 1 ? [0, 4, 4, 0] : 0} isAnimationActive={false} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-line pt-3 text-[12px]">
                {result.tiers.map((t, i) => (
                  <div key={t.id}>
                    <div className="flex items-center gap-1.5 font-medium text-ink-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: TIER_COLORS[i] }} /> {t.name}
                    </div>
                    <div className="mt-0.5 text-muted tabular">
                      {pct(t.customerShare, 0)} of customers, {pct(t.mrrShare, 0)} of revenue
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader
                title={`${sel.name}: revenue at every price`}
                subtitle="New monthly revenue if only this plan's price changes"
                className="flex-wrap gap-y-2.5"
                actions={
                  <Segmented
                    size="sm"
                    value={sel.id}
                    onChange={(v) => selectTier(v)}
                    options={tiers.map((t) => ({ value: t.id, label: t.name }))}
                  />
                }
              />
              <div className="h-[230px]">
                <ResponsiveContainer>
                  <AreaChart data={sweep.points} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e3eae6" />
                    <XAxis dataKey="price" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => money(v)} tick={{ fontSize: 11, fill: '#50635a' }} axisLine={{ stroke: '#b9c7bf' }} tickLine={false} />
                    <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: '#50635a' }} axisLine={false} tickLine={false} width={52} domain={['auto', 'auto']} />
                    <Tooltip
                      contentStyle={{ borderRadius: 8, border: '1px solid #d5ded9', fontSize: 12 }}
                      labelFormatter={(v) => `${sel.name} at ${money(Number(v))}`}
                      formatter={(v: number, name) => (name === 'mrr' ? [money(v), 'New monthly revenue'] : [num(v), 'Customers'])}
                    />
                    <Area type="monotone" dataKey="mrr" stroke="#14532d" strokeWidth={2} fill="#14532d" fillOpacity={0.07} isAnimationActive={false} />
                    <ReferenceLine x={sel.price} stroke="#10231c" strokeDasharray="3 3" label={{ value: `Now ${money(sel.price)}`, position: 'insideBottomLeft', fontSize: 11, fill: '#2c4138' }} />
                    <ReferenceDot
                      x={sweep.optimum.price}
                      y={sweep.optimum.mrr}
                      r={5}
                      fill="#10231c"
                      stroke="white"
                      strokeWidth={2}
                      label={{ value: `Peak ${money(sweep.optimum.price)}`, position: bestSpot < 0.7 ? 'right' : 'left', fontSize: 11, fill: '#10231c', fontWeight: 600 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-line pt-3 text-[12.5px]">
                <span className="text-muted">
                  Most revenue at {money(sweep.optimum.price)}:{' '}
                  <span className={sweep.optimum.mrr > sweep.current.mrr ? 'font-medium text-brand-700' : ''}>
                    {sweep.optimum.mrr > sweep.current.mrr ? '+' : ''}
                    {pct(relChange(sweep.optimum.mrr, sweep.current.mrr))}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="subtle"
                  disabled={sweep.optimum.price === sel.price}
                  onClick={() => {
                    updateTier(sel.id, { price: sweep.optimum.price });
                    toast(`${sel.name} set to ${money(sweep.optimum.price)}`);
                  }}
                >
                  Use {money(sweep.optimum.price)}
                </Button>
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-1.5">
                  <Sparkles size={15} className="text-brand-600" /> Insights
                </span>
              }
              subtitle={`What each of your changes does on its own, compared with “${baseline.name}”.`}
            />
            <div className="divide-y divide-line">
              {insights.map((ins) => (
                <InsightRow key={ins.id + ins.title} ins={ins} />
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-5 xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader title="Market assumptions" subtitle="Applies to every plan" />
            <div className="space-y-5">
              <SliderRow label="Qualified leads / month" value={num(a.leads)}>
                <Slider label="Qualified leads per month" min={200} max={6000} step={100} value={a.leads} onChange={(v) => setAssumptions({ leads: v })} />
              </SliderRow>
              <SliderRow label="Trial rate" value={pct(a.trialRate, 0)} hint={`${num(a.leads * a.trialRate)} trials`}>
                <Slider label="Trial rate" min={0.05} max={0.6} step={0.01} value={a.trialRate} onChange={(v) => setAssumptions({ trialRate: v })} />
              </SliderRow>
              <SliderRow label="Annual discount" value={pct(a.annualDiscount, 0)} hint={`${pct(result.annualShare, 0)} pay yearly`}>
                <Slider label="Annual billing discount" min={0} max={0.4} step={0.01} value={a.annualDiscount} onChange={(v) => setAssumptions({ annualDiscount: v })} />
              </SliderRow>
              <div className="border-t border-line pt-4">
                <div className="mb-3 text-[13px] font-medium text-ink-2">Leads by company size</div>
                <div className="space-y-3.5">
                  {SEGMENTS.map((s) => (
                    <SliderRow key={s} label={SEGMENT_LABEL[s]} value={pct(a.mix[s], 0)} hint={`${pct(result.segments[s].conversion, 0)} convert`}>
                      <Slider label={`${SEGMENT_LABEL[s]} share of leads`} min={0} max={1} step={0.01} value={a.mix[s]} onChange={(v) => setAssumptions({ mix: rebalanceMix(a.mix, s, v) })} />
                    </SliderRow>
                  ))}
                </div>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Why people on a trial don't buy" subtitle="People a month, by main reason" />
            <div className="space-y-2.5 text-[13px]">
              {[
                ['Not enough value at these prices', result.blockers.value],
                ['Over budget for a plan that fits', result.blockers.budget],
                ['Needs more seats than the plans allow', result.blockers.seats],
                ['Missing a must-have feature', result.blockers.mustHave],
              ].map(([label, v]) => (
                <div key={label as string}>
                  <div className="mb-1 flex justify-between">
                    <span className="text-ink-2">{label}</span>
                    <span className="font-medium tabular">{num(v as number)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                    <motion.div className="h-full rounded-full bg-dear" animate={{ width: `${Math.min(100, ((v as number) / Math.max(1, result.trials - result.customers)) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <SaveScenarioModal open={saveOpen} onClose={() => setSaveOpen(false)} />
      <PrefillModal open={prefillOpen} onClose={() => setPrefillOpen(null)} />
    </div>
  );
}

function Kpi({
  label,
  value,
  delta,
  invert,
  sub,
  strong,
}: {
  label: string;
  value: string;
  delta?: number;
  invert?: boolean;
  sub?: string;
  strong?: boolean;
}) {
  const flat = delta === undefined || Math.abs(delta) < 0.0005;
  const good = delta !== undefined && (invert ? delta < 0 : delta > 0);
  return (
    <div className="min-w-0">
      <div className="text-[12px] leading-snug font-medium text-muted xl:min-h-[33px]">{label}</div>
      <motion.div key={value} initial={{ opacity: 0.55 }} animate={{ opacity: 1 }} className={clsx('mt-1 font-semibold tracking-tight tabular', strong ? 'text-[24px] text-brand-800' : 'text-[22px] text-ink')}>
        {value}
      </motion.div>
      {delta !== undefined && (
        <div className={clsx('mt-0.5 flex items-center gap-0.5 text-[12px] font-medium tabular', flat ? 'text-muted' : good ? 'text-brand-700' : 'text-dear-deep')}>
          {!flat && (delta > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />)}
          {flat ? 'No change' : `${delta > 0 ? '+' : ''}${(delta * 100).toFixed(1)}%`}
          <span className="ml-1 font-normal text-faint">vs baseline</span>
        </div>
      )}
      {sub && <div className="mt-0.5 text-[11.5px] leading-snug text-faint">{sub}</div>}
    </div>
  );
}

function SliderRow({ label, value, hint, children }: { label: string; value: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-0.5 flex items-baseline justify-between text-[12.5px]">
        <span className="text-ink-2">{label}</span>
        <span className="tabular">
          {hint && <span className="mr-1.5 text-faint">{hint}</span>}
          <span className="font-semibold text-ink">{value}</span>
        </span>
      </div>
      {children}
    </div>
  );
}

function TierCard({
  tier,
  base,
  color,
  selected,
  stats,
  onSelect,
  onChange,
  onToggle,
}: {
  tier: Tier;
  base?: Tier;
  color: string;
  selected: boolean;
  stats: ReturnType<typeof simulate>['tiers'][number];
  onSelect: () => void;
  onChange: (p: Partial<Tier>) => void;
  onToggle: (f: Tier['features'][number]) => void;
}) {
  const [priceText, setPriceText] = useState(String(tier.price));
  const [nameText, setNameText] = useState(tier.name);
  useEffect(() => setNameText(tier.name), [tier.name]);
  const [seatText, setSeatText] = useState(tier.seatLimit === null ? '' : String(tier.seatLimit));
  useEffect(() => setPriceText(String(tier.price)), [tier.price]);
  useEffect(() => setSeatText(tier.seatLimit === null ? '' : String(tier.seatLimit)), [tier.seatLimit]);
  const priceErr = !(Number(priceText) >= 1) ? 'Enter a price of at least $1' : Number(priceText) > 5000 ? 'Keep it under $5,000' : undefined;
  const seatErr = tier.seatLimit !== null && !(Number(seatText) >= 1) ? 'At least 1 seat' : undefined;

  return (
    <div
      onClick={onSelect}
      className={clsx(
        'relative cursor-pointer rounded-[10px] border bg-surface p-4 transition-all',
        selected ? 'border-brand-500 ring-3 ring-brand-500/15' : 'border-line hover:border-line-strong',
      )}
    >
      <div className="absolute inset-x-0 top-0 h-1 rounded-t-[9px]" style={{ background: color }} />
      <div className="flex items-center justify-between gap-2">
        <input
          aria-label={`${tier.name} plan name`}
          value={nameText}
          maxLength={24}
          onChange={(e) => {
            setNameText(e.target.value);
            if (e.target.value.trim()) onChange({ name: e.target.value });
          }}
          onBlur={() => {
            const name = nameText.trim() || tier.name.trim();
            setNameText(name);
            if (name !== tier.name) onChange({ name });
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-full rounded-[10px] bg-transparent px-1 py-0.5 -ml-1 text-[16px] font-semibold text-ink outline-none hover:bg-sunken focus:bg-sunken"
        />
        {selected ? (
          <Badge tone="green">On the chart</Badge>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            aria-label={`Chart ${tier.name}`}
            className="shrink-0 rounded-[10px] px-2 py-1 text-[12px] font-medium text-brand-700 hover:bg-sunken"
          >
            Chart
          </button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3" onClick={(e) => e.stopPropagation()}>
        <div>
          <Label>Price / mo</Label>
          <Input
            aria-label={`${tier.name} price per month`}
            prefix="$"
            type="number"
            min={1}
            value={priceText}
            invalid={!!priceErr}
            onChange={(e) => {
              setPriceText(e.target.value);
              const v = Number(e.target.value);
              if (v >= 1 && v <= 5000) onChange({ price: Math.round(v) });
            }}
            className="pr-2 tabular"
          />
          {base && base.price !== tier.price && !priceErr && <div className="mt-1 text-[11px] text-faint tabular">was {money(base.price)}</div>}
          <FieldError>{priceErr}</FieldError>
        </div>
        <div>
          <Label>Seat limit</Label>
          <Input
            aria-label={`${tier.name} seat limit`}
            type="number"
            min={1}
            placeholder="No limit"
            disabled={tier.seatLimit === null}
            value={seatText}
            invalid={!!seatErr}
            onChange={(e) => {
              setSeatText(e.target.value);
              const v = Number(e.target.value);
              if (v >= 1) onChange({ seatLimit: Math.round(v) });
            }}
            className="pr-2 tabular"
          />
          <FieldError>{seatErr}</FieldError>
        </div>
      </div>
      <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 text-[12.5px] text-ink-2" onClick={(e) => e.stopPropagation()}>
        Unlimited seats
        <Switch size="sm" checked={tier.seatLimit === null} onChange={(v) => onChange({ seatLimit: v ? null : base?.seatLimit ?? 25 })} label={`Unlimited seats in ${tier.name}`} />
      </label>
      <div className="mt-2" onClick={(e) => e.stopPropagation()}>
        <input
          type="range"
          aria-label={`${tier.name} price`}
          className="gl-range"
          min={5}
          max={Math.max(600, tier.price * 1.5)}
          value={tier.price}
          style={{ ['--fill' as string]: `${((tier.price - 5) / (Math.max(600, tier.price * 1.5) - 5)) * 100}%` }}
          onChange={(e) => onChange({ price: Number(e.target.value) })}
        />
      </div>
      <div className="mt-3 space-y-1.5 border-t border-line pt-3" onClick={(e) => e.stopPropagation()}>
        {FEATURES.map((f) => {
          const on = tier.features.includes(f.id);
          const changed = base ? on !== base.features.includes(f.id) : false;
          return (
            <label key={f.id} className="flex cursor-pointer items-center justify-between gap-2 text-[12.5px]">
              <span className={clsx('flex items-center gap-1.5', on ? 'text-ink-2' : 'text-faint')}>
                {f.name}
                {changed && <span className="h-1.5 w-1.5 rounded-full bg-pine" title="Changed from baseline" />}
              </span>
              <Switch size="sm" checked={on} onChange={() => onToggle(f.id)} label={`${f.name} in ${tier.name}`} />
            </label>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 rounded-[10px] bg-sunken px-3 py-2 text-[12px] whitespace-nowrap tabular">
        <span className="text-muted">{num(stats.customers)} customers</span>
        <span className="font-semibold text-ink">{money(stats.mrr)} a month</span>
      </div>
    </div>
  );
}

function InsightRow({ ins }: { ins: Insight }) {
  const icon = {
    up: <ArrowUpRight size={15} className="text-brand-700" />,
    down: <ArrowDownRight size={15} className="text-dear-deep" />,
    mixed: <ArrowUpRight size={15} className="text-dear" />,
    info: <Info size={15} className="text-cheap-deep" />,
    warn: <TriangleAlert size={15} className="text-dear" />,
  }[ins.tone];
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-sunken">{icon}</span>
      <div>
        <div className="text-[13.5px] font-medium text-ink">{ins.title}</div>
        <div className="mt-0.5 text-[12.5px] text-muted">{ins.detail}</div>
      </div>
    </motion.div>
  );
}

function SaveScenarioModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const scenarios = useStore((s) => s.scenarios);
  const saveScenario = useStore((s) => s.saveScenario);
  const toast = useStore((s) => s.toast);
  const tiers = useStore((s) => s.lab.tiers);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setName(tiers.map((t) => `${t.name} $${t.price}`).join(' / '));
      setNote('');
      setTouched(false);
    }
  }, [open, tiers]);
  const err = !name.trim()
    ? 'Name the scenario.'
    : scenarios.some((s) => s.name.toLowerCase() === name.trim().toLowerCase())
      ? 'A scenario with this name already exists.'
      : undefined;
  const save = () => {
    setTouched(true);
    if (err) return;
    saveScenario(name.trim(), note.trim());
    toast(`Saved "${name.trim()}"`, 'success', { label: 'Compare scenarios', href: '/scenarios' });
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save as scenario"
      description="Keeps these plans and market assumptions. Compare up to three scenarios with the baseline."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setTouched(true);
              if (err) return;
              saveScenario(name.trim(), note.trim());
              onClose();
              navigate('/scenarios');
            }}
          >
            Save and compare
          </Button>
          <Button variant="primary" onClick={save}>
            Save scenario
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="scn-name">Name</Label>
          <Input id="scn-name" data-autofocus value={name} invalid={touched && !!err} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <FieldError>{touched ? err : undefined}</FieldError>
        </div>
        <div>
          <Label htmlFor="scn-note" hint="Optional">
            Note
          </Label>
          <Textarea id="scn-note" rows={2} placeholder="What's the idea behind this setup?" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function PrefillModal({ open, onClose }: { open: string | null; onClose: () => void }) {
  const studies = useStore((s) => s.studies);
  const tiers = useStore((s) => s.lab.tiers);
  const setTiers = useStore((s) => s.setTiers);
  const toast = useStore((s) => s.toast);
  const usable = studies.filter((s) => s.responses.length >= MIN_ANSWERS);
  const [studyId, setStudyId] = useState('');
  useEffect(() => {
    if (!open) return;
    const pre = usable.find((s) => s.id === open) ?? usable[0];
    setStudyId(pre?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const study = usable.find((s) => s.id === studyId);
  const vw = useMemo(() => (study ? computeTrimmed(study.responses) : null), [study]);
  // The lab works per month, so a yearly study is divided by 12 before its prices go in.
  const proposal = useMemo(() => {
    if (!study || !vw || !hasEnough(vw)) return null;
    const [low, middle, high] = [vw.pmc, ((vw.opp ?? 0) + (vw.ipp ?? 0)) / 2, vw.pme].map((p) => labPrice(study, p));
    if (low === null || high === null || !middle) return null;
    return [low * 0.5, middle, high * 2.1].map((p) => Math.min(5000, Math.max(1, nicePrice(p))));
  }, [study, vw]);
  return (
    <Modal
      open={!!open}
      onClose={onClose}
      title="Prefill plan prices from a study"
      description="A starting point, not a rule. The middle plan goes where buyers object least, the entry plan at half the lowest accepted price, and the top plan at about twice the highest."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!proposal}
            onClick={() => {
              if (!proposal) return;
              setTiers(tiers.map((t, i) => ({ ...t, price: proposal[i] ?? t.price })));
              toast(`Prices set from "${study?.name}"`);
              onClose();
            }}
          >
            Apply prices
          </Button>
        </>
      }
    >
      {usable.length === 0 ? (
        <p className="text-[13px] text-muted">No study has {MIN_ANSWERS} answers yet. Prices can be prefilled once one does.</p>
      ) : (
        <div className="space-y-4">
          <div>
            <Label htmlFor="prefill-study">Study</Label>
            <Select id="prefill-study" value={studyId} onChange={(e) => setStudyId(e.target.value)}>
              {usable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({num(s.responses.length)} answers{s.sample ? ', sample data' : ''}{s.status === 'fielding' ? ', still collecting' : ''})
                </option>
              ))}
            </Select>
          </div>
          {study && vw && (
            <div className="rounded-[10px] bg-sunken p-4 text-[13px]">
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-ink-2 tabular">
                <span>
                  Accepted range <b>{studyRange(study, vw)}</b>
                </span>
                <span>
                  Fewest objections <b>{studyMoney(study, vw.opp)}</b>
                </span>
                <span>
                  Seen as normal <b>{studyMoney(study, vw.ipp)}</b>
                </span>
              </div>
            </div>
          )}
          {proposal && (
            <div className="grid grid-cols-3 gap-3">
              {tiers.map((t, i) => (
                <div key={t.id} className="rounded-[10px] border border-line p-3">
                  <div className="text-[12px] text-muted">{t.name}</div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular">
                    <span className="text-[20px] font-semibold">{money(proposal[i])}</span>
                  </div>
                  <div className="text-[11.5px] text-faint tabular">now {money(t.price)}</div>
                </div>
              ))}
            </div>
          )}
          {study && vw && !proposal && (
            <p className="text-[13px] text-ink-2">This study has no recommended price yet, so there is nothing to prefill from. Open its result to see why.</p>
          )}
          <p className="text-[12.5px] leading-relaxed text-muted">
            {study?.billing === 'annual' && 'The study asked for yearly prices. The plans above show them per month. '}
            {study && !sameCurrencyAsLab(study) && `The lab works in dollars and the study is in ${study.currency}. The numbers are copied, not converted. `}
            Features and seat limits stay as they are.
          </p>
        </div>
      )}
    </Modal>
  );
}
