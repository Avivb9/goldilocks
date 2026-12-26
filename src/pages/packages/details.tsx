import clsx from 'clsx';
import { Check, Plus, X } from 'lucide-react';
import { useDeferredValue, useId, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { KindTag } from '../../components/facts';
import { NumberField } from '../../components/NumberField';
import { Button, Label, Segmented, Select, Slider, Switch, Textarea } from '../../components/ui';
import { currencySymbol, num } from '../../logic/format';
import { addFeatures, changePlan, changeText, featureNames, newPlan, removeFeature, setDraft, setToday, seatsText, surveyedPlan, toggleFeature, triedPlans, updateFeature, type PlanChange } from '../../logic/pack';
import { ASSUMED, buyerMix, comparePlans, featureShares, MAX_FEATURES, MAX_PLANS, poorFit, splitToday, sweepPrice, type Fit, type PackResult, type Reason } from '../../logic/packModel';
import { SEGMENT_LABEL, SEGMENT_SIZE, SEGMENTS, type Pack, type Plan, type Segment, type SegmentMix, type Study, type VWResponse } from '../../logic/types';
import { per, planColors, pricer, SpanBar, todayName } from './parts';

type Change = (fn: (p: Pack) => Pack) => void;
const lead = 'max-w-[68ch] text-[15px] leading-relaxed text-ink-2';
const th = 'py-2 pr-4 text-left align-bottom text-[13px] font-semibold text-muted';
const td = 'border-t border-line py-2 pr-4 align-middle text-[14px]';

// ---- Plans and features -------------------------------------------------------------------------

export function FeatureTable({ study, pack, answers, change, changeWithUndo }: { study: Study; pack: Pack; answers: VWResponse[]; change: Change; changeWithUndo: (fn: (p: Pack) => Pack, message: string) => void }) {
  const [side, setSide] = useState<'option' | 'today'>('option');
  const [adding, setAdding] = useState(pack.features.length === 0);
  const [text, setText] = useState('');
  const id = useId();
  const plans = side === 'today' ? pack.today : triedPlans(pack);
  const shares = useMemo(() => featureShares(answers, pack.features), [answers, pack.features]);
  const today = todayName(pack);
  const names = featureNames(text);

  const setPlan = (planId: string, patch: Partial<Plan>) =>
    change((p) => (side === 'today' ? setToday(p, p.today.map((x) => (x.id === planId ? { ...x, ...patch } : x))) : changePlan(p, planId, patch)));
  const removePlan = (plan: Plan) =>
    changeWithUndo((p) => (side === 'today' ? setToday(p, p.today.filter((x) => x.id !== plan.id)) : setDraft(p, triedPlans(p).filter((x) => x.id !== plan.id))), `Removed ${plan.name}${side === 'today' ? '' : ' from this option'}.`);
  const addPlan = () => {
    const top = Math.max(...plans.map((p) => p.price));
    const fresh = newPlan({ name: `Plan ${plans.length + 1}`, price: Math.round(top * 1.5 * 100) / 100, features: pack.features.map((f) => f.id) });
    change((p) => (side === 'today' ? setToday(p, [...p.today, fresh]) : setDraft(p, [...triedPlans(p), fresh])));
  };
  const add = () => {
    if (!names.length) return;
    change((p) => {
      const { pack: next, added } = addFeatures(p, names);
      // The plan in the survey and the dearer ones most likely have them. Unticking is quicker than ticking.
      const from = surveyedPlan(next)?.price ?? 0;
      return setToday(next, next.today.map((x) => (x.price >= from ? { ...x, features: [...x.features, ...added.map((f) => f.id)] } : x)));
    });
    setText('');
    setAdding(false);
    setSide('today');
  };

  return (
    <div>
      {pack.features.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Segmented
            value={side}
            onChange={setSide}
            options={[
              { value: 'option', label: 'What you try' },
              { value: 'today', label: today },
            ]}
          />
          <p className="text-[14px] text-muted">{side === 'today' ? `Tick what each plan has ${pack.unsold ? 'in your first idea' : 'today'}.` : `A dot marks a change from ${pack.unsold ? 'your first idea' : 'today'}.`}</p>
        </div>
      )}

      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Plans and features">
        <table className="w-full min-w-[620px] border-collapse">
          <thead>
            <tr>
              <th className={clsx(th, 'w-[26%] min-w-[150px]')} scope="col">
                Plan
              </th>
              {plans.map((p) => (
                <th key={p.id} scope="col" className="min-w-[128px] py-2 pr-4 text-left align-bottom">
                  <span className="flex items-center justify-between gap-1">
                    <input
                      aria-label={`Name of ${p.name || 'this plan'}`}
                      value={p.name}
                      maxLength={40}
                      onChange={(e) => setPlan(p.id, { name: e.target.value })}
                      className="h-9 w-full min-w-0 rounded-[8px] border border-transparent bg-transparent text-[15px] font-semibold hover:border-line-strong hover:bg-surface hover:px-2 focus:border-ink focus:bg-surface focus:px-2"
                    />
                    {plans.length > 1 && (
                      <button type="button" aria-label={`Remove ${p.name}`} onClick={() => removePlan(p)} className="flex h-9 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted hover:bg-sunken hover:text-ink">
                        <X size={15} />
                      </button>
                    )}
                  </span>
                </th>
              ))}
              {pack.features.length > 0 && (
                <>
                  <th scope="col" className={clsx(th, 'min-w-[140px] border-l border-line pl-4')}>
                    Won’t buy without it
                  </th>
                  <th scope="col" className={clsx(th, 'min-w-[140px]')}>
                    Would pay more for it
                  </th>
                  <th scope="col" className="w-10">
                    <span className="sr-only">Remove</span>
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className={clsx(td, 'text-left font-medium')}>
                Price {per(study)}
              </th>
              {plans.map((p) => (
                <td key={p.id} className={td}>
                  <NumberField id={`${id}-price-${p.id}`} hideLabel label={`Price of ${p.name}`} prefix={currencySymbol(study.currency)} value={p.price} min={0.01} max={1_000_000} error="Above zero." onCommit={(v) => v !== undefined && setPlan(p.id, { price: v })} />
                </td>
              ))}
              {pack.features.length > 0 && <td colSpan={3} className={clsx(td, 'border-l pl-4')} />}
            </tr>
            <tr>
              <th scope="row" className={clsx(td, 'text-left font-medium')}>
                User limit
              </th>
              {plans.map((p) => (
                <td key={p.id} className={td}>
                  <NumberField id={`${id}-seats-${p.id}`} hideLabel label={`User limit of ${p.name}`} placeholder="None" value={p.seatLimit ?? undefined} min={1} max={1_000_000} error="1 or more." onCommit={(v) => setPlan(p.id, { seatLimit: v === undefined ? null : Math.round(v) })} />
                </td>
              ))}
              {pack.features.length > 0 && <td colSpan={3} className={clsx(td, 'border-l pl-4')} />}
            </tr>
            {pack.features.map((f) => {
              const s = shares[f.id];
              return (
                <tr key={f.id}>
                  <th scope="row" className={clsx(td, 'text-left font-medium')}>
                    {f.name}
                  </th>
                  {plans.map((p) => {
                    const on = p.features.includes(f.id);
                    const was = pack.today.find((x) => x.id === p.id)?.features.includes(f.id);
                    const changed = side === 'option' && was !== undefined && was !== on;
                    return (
                      <td key={p.id} className={td}>
                        <span className="flex items-center gap-2.5">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            aria-label={`${f.name} in ${p.name}${changed ? ', changed' : ''}`}
                            onClick={() => setPlan(p.id, { features: toggleFeature(p, f.id).features })}
                            className={clsx('flex h-8 w-8 items-center justify-center rounded-[8px] border', on ? 'border-pine bg-pine text-white' : 'border-line-strong bg-surface hover:border-ink')}
                          >
                            {on && <Check size={17} strokeWidth={2.75} />}
                          </button>
                          {changed && <span className="h-2 w-2 rounded-full bg-ink" aria-hidden />}
                        </span>
                      </td>
                    );
                  })}
                  {(['must', 'extra'] as const).map((k) => {
                    const kind = k === 'must' ? s.mustKind : s.extraKind;
                    return (
                      <td key={k} className={clsx(td, k === 'must' && 'border-l pl-4')}>
                        <span className="flex items-center gap-2">
                          {kind === 'measured' ? (
                            <span className="w-[74px] font-semibold tabular">{Math.round(s[k] * 100)}%</span>
                          ) : (
                            <NumberField
                              id={`${id}-${k}-${f.id}`}
                              className="w-[74px] [&_input]:pr-7"
                              hideLabel
                              label={k === 'must' ? `Percent of buyers who won’t buy without ${f.name}` : `Percent of buyers who would pay more for ${f.name}`}
                              suffix="%"
                              placeholder={String(ASSUMED[k] * 100)}
                              value={f[k] === undefined ? undefined : Math.round(f[k]! * 1000) / 10}
                              min={0}
                              max={100}
                              error="0 to 100."
                              onCommit={(v) => change((x) => updateFeature(x, f.id, { [k]: v === undefined ? undefined : v / 100 }))}
                            />
                          )}
                          <KindTag kind={kind} />
                        </span>
                      </td>
                    );
                  })}
                  <td className={clsx(td, 'pr-0')}>
                    <button type="button" aria-label={`Remove ${f.name}`} onClick={() => changeWithUndo((x) => removeFeature(x, f.id), `Removed ${f.name} from every plan.`)} className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-sunken hover:text-ink">
                      <X size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <Button icon={<Plus size={16} />} disabled={plans.length >= MAX_PLANS} onClick={addPlan}>
          Add a plan
        </Button>
        {!adding && pack.features.length < MAX_FEATURES && (
          <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
            Add features
          </Button>
        )}
      </div>
      {adding && (
        <form
          className="mt-5 max-w-[620px]"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Label htmlFor={`${id}-new`} hint={`Up to ${MAX_FEATURES}`}>
            Your features, one on each line
          </Label>
          <Textarea id={`${id}-new`} rows={5} className="text-[15px]" placeholder={'Single sign-on\nAPI access\nAudit log'} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="mt-2 text-[14px] leading-relaxed text-muted">Paste them from your pricing page. Only list the ones that could move between plans.</p>
          <div className="mt-3 flex gap-2">
            <Button type="submit" variant="primary" disabled={!names.length}>
              {names.length > 1 ? `Add ${names.length} features` : 'Add feature'}
            </Button>
            {pack.features.length > 0 && (
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
      {pack.features.some((f) => shares[f.id].mustKind === 'assumed') && (
        <p className={clsx(lead, 'mt-5')}>
          Values marked “Assumed” are starting points. Type in what you know from sales calls, or import a file with the columns <strong className="font-semibold">must</strong> and <strong className="font-semibold">extra</strong>.
        </p>
      )}
    </div>
  );
}

// ---- Revenue at every price ---------------------------------------------------------------------

const pctTick = (v: number) => (v === 0 ? 'Same' : `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}%`);

export function PriceSweepChart({ study, pack, answers, planId, accepted, onPlan, onUse }: { study: Study; pack: Pack; answers: VWResponse[]; planId: string; accepted: [number, number] | null; onPlan: (id: string) => void; onUse: (planId: string, price: number) => void }) {
  const m = pricer(study);
  const id = useId();
  const plans = triedPlans(pack);
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const start = pack.today.find((p) => p.id === plan.id)?.price ?? plan.price;
  const [table, setTable] = useState(false);
  // Fixed around the starting price, so the chart keeps still while the price moves.
  const prices = useMemo(() => {
    const lo = start * 0.5;
    const hi = start * 2;
    const raw = (hi - lo) / 24;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw) ?? raw;
    const out: number[] = [];
    for (let p = Math.ceil(lo / step) * step; p <= hi + 1e-9; p += step) out.push(Number(p.toFixed(2)));
    return out;
  }, [start]);
  const sweep = useDeferredValue(useMemo(() => sweepPrice(answers, pack, plans, plan.id, prices), [answers, pack, plans, plan.id, prices]));
  const data = sweep.points.map((p) => ({ price: p.price, band: [p.low * 100, p.high * 100], mid: p.mid * 100 }));
  const best = sweep.strongest;
  const ticks = useMemo(() => {
    const raw = (prices[prices.length - 1] - prices[0]) / 5;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw) ?? raw;
    const out: number[] = [];
    for (let v = Math.ceil(prices[0] / step) * step; v <= prices[prices.length - 1] + 1e-9; v += step) out.push(Number(v.toFixed(2)));
    return out;
  }, [prices]);
  const inside = best && plan.price >= best[0] && plan.price <= best[1];
  const target = best ? prices.filter((p) => p >= best[0] && p <= best[1]) : [];
  const use = target[Math.floor(target.length / 2)];
  // The best price may lie beyond the last one tried.
  const open = !!best && best[1] >= prices[prices.length - 1];
  const above = !!best && !!accepted && plan.id === pack.surveyed && best[0] > accepted[1];
  // The far ends can fall off a cliff. Below 60% less nobody needs the detail.
  const floor = Math.max(-60, Math.floor(Math.min(...data.map((d) => d.band[0])) / 20) * 20);
  const ceil = Math.max(20, Math.ceil(Math.max(...data.map((d) => d.band[1])) / 20) * 20);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h3 className="font-display text-[22px] leading-tight">
            {best ? (open ? `Strongest at ${m(best[0])} or more` : best[0] === best[1] ? `Strongest around ${m(best[0])}` : `Strongest from ${m(best[0])} to ${m(best[1])}`) : 'No price stands out'}
          </h3>
          <p className={clsx(lead, 'mt-1.5')}>
            {best ? (inside ? `${plan.name} at ${m(plan.price)} is inside that stretch.` : `${plan.name} is at ${m(plan.price)} in this option.`) : 'None of these prices brings in clearly more than the others.'} The other plans keep their prices.
          </p>
          {above && (
            <p className={clsx(lead, 'mt-1.5')}>
              That is above {m(Math.round(accepted[1]))}, the top of the range buyers accept. Fewer customers who each pay more can still bring in more money, but more people will object. Test a smaller step first.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {plans.length > 1 && (
            <div>
              <Label htmlFor={`${id}-plan`}>Plan</Label>
              <Select id={`${id}-plan`} className="h-10 min-w-[150px]" value={plan.id} onChange={(e) => onPlan(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {best && !inside && !above && use !== undefined && (
            <Button className="h-10" onClick={() => onUse(plan.id, use)}>
              Try {m(use)}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-6 h-[320px] w-full">
        <ResponsiveContainer>
          <ComposedChart accessibilityLayer data={data} margin={{ top: 26, right: 22, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="#e4ebe7" vertical={false} />
            {best && <ReferenceArea x1={best[0]} x2={best[1] === best[0] ? best[1] + (prices[1] - prices[0]) / 2 : best[1]} fill="#dce8e0" fillOpacity={0.8} stroke="none" ifOverflow="hidden" />}
            <XAxis dataKey="price" type="number" domain={[prices[0], prices[prices.length - 1]]} ticks={ticks} interval="preserveStartEnd" minTickGap={24} tickFormatter={m} tick={{ fontSize: 12, fill: '#50635a' }} tickLine={false} axisLine={{ stroke: '#b9c7bf' }} />
            <YAxis domain={[floor, ceil]} allowDataOverflow tickCount={5} tickFormatter={pctTick} tick={{ fontSize: 12, fill: '#50635a' }} tickLine={false} axisLine={false} width={48} />
            <Tooltip
              cursor={{ stroke: '#10231c', strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !d) return null;
                return (
                  <div className="rounded-[10px] border border-line-strong bg-surface px-3.5 py-2.5 text-[13px] text-ink">
                    <div className="text-[16px] font-semibold tabular">{m(d.price)}</div>
                    <div className="mt-1 font-medium tabular">{changeText({ low: d.band[0] / 100, mid: d.mid / 100, high: d.band[1] / 100 })}</div>
                    <div className="text-muted">Revenue from new buyers</div>
                  </div>
                );
              }}
            />
            <ReferenceLine y={0} stroke="#10231c" strokeWidth={1} />
            <Area dataKey="band" stroke="none" fill="#14532d" fillOpacity={0.18} isAnimationActive={false} activeDot={false} />
            <Line dataKey="mid" stroke="#14532d" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            <ReferenceLine x={plan.price} stroke="#10231c" strokeDasharray="4 3" ifOverflow="hidden" label={{ value: `This option, ${m(plan.price)}`, position: 'top', fontSize: 13, fontWeight: 600, fill: '#10231c' }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-2">
          <span className="h-3 w-5 rounded-[3px] bg-pine/20" aria-hidden /> Likely change in revenue
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 bg-pine" aria-hidden /> Middle of it
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-5 rounded-[3px] bg-brand-100" aria-hidden /> Strongest prices
        </span>
        <button type="button" aria-expanded={table} onClick={() => setTable((v) => !v)} className="min-h-8 font-semibold text-pine underline underline-offset-4">
          {table ? 'Hide the table' : 'Show as a table'}
        </button>
      </div>
      {table && (
        <div className="mt-4 max-h-[360px] max-w-[480px] overflow-auto" tabIndex={0} role="region" aria-label="Revenue at every price">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Price of {plan.name}
                </th>
                <th scope="col" className={th}>
                  Revenue from new buyers
                </th>
              </tr>
            </thead>
            <tbody>
              {sweep.points.map((p) => (
                <tr key={p.price}>
                  <td className={clsx(td, 'tabular')}>{m(p.price)}</td>
                  <td className={clsx(td, 'tabular')}>{changeText(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---- Each change alone --------------------------------------------------------------------------

export function ChangesAlone({ pack, answers, changes }: { pack: Pack; answers: VWResponse[]; changes: PlanChange[] }) {
  const rows = useMemo(() => changes.map((c) => ({ ...c, result: comparePlans(answers, pack, c.plans) })), [answers, changes, pack]);
  const far = Math.max(0.1, ...rows.map((r) => (r.result.revenue ? Math.max(Math.abs(r.result.revenue.low), Math.abs(r.result.revenue.high)) : 0)));
  return (
    <div>
      <p className={lead}>Each line makes one change and leaves the rest as it is {pack.unsold ? 'in your first idea' : 'today'}. They don’t add up exactly, because changes affect each other.</p>
      <ul className="mt-5">
        {rows.map((r) => (
          <li key={r.text} className="grid items-center gap-x-8 gap-y-2 border-t border-line py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px]">
            <span className="text-[15px] font-medium">{r.text}</span>
            {r.result.revenue ? (
              <>
                <SpanBar span={r.result.revenue} scale={far} size="sm" />
                <span className="text-[15px] font-semibold tabular md:text-right">{changeText(r.result.revenue)}</span>
              </>
            ) : (
              <span className="text-[14px] text-muted md:col-span-2">Nothing to compare with</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Who buys -----------------------------------------------------------------------------------

export function WhoBuys({ pack, plans, result }: { pack: Pack; plans: Plan[]; result: PackResult }) {
  const colors = planColors(plans);
  const sizes = SEGMENTS.filter((s) => result.bySize[s].answers > 0);
  const rows = [{ key: 'all', label: 'All buyers', n: undefined as number | undefined, picks: result.picksThen }, ...(sizes.length > 1 ? sizes.map((s) => ({ key: s, label: SEGMENT_LABEL[s], n: result.bySize[s].answers, picks: result.picksBySize[s] })) : [])];
  const p100 = (v: number) => `${Math.round(v * 100)}%`;
  const today = todayName(pack);
  return (
    <div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[14px]">
        {plans.map((p) => (
          <span key={p.id} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-[3px]" style={{ background: colors[p.id] }} aria-hidden /> {p.name}
          </span>
        ))}
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] border border-line-strong bg-sunken" aria-hidden /> No plan
        </span>
      </div>
      <div className="mt-5 space-y-3" aria-hidden>
        {rows.map((r) => (
          <div key={r.key} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[130px_minmax(0,1fr)]">
            <span className="text-[14px] font-medium">{r.label}</span>
            <span className="flex h-7 gap-0.5 overflow-hidden rounded-[4px] bg-sunken">
              {plans.map((p) => (r.picks[p.id] > 0.002 ? <span key={p.id} className="h-full" style={{ width: `${r.picks[p.id] * 100}%`, background: colors[p.id] }} /> : null))}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Share of buyers who take each plan">
        <table className="w-full min-w-[520px] border-collapse">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Share of buyers
              </th>
              {plans.map((p) => (
                <th key={p.id} scope="col" className={th}>
                  {p.name}
                </th>
              ))}
              <th scope="col" className={th}>
                No plan
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className={clsx(td, 'text-left font-medium')}>
                  {r.label}
                  {r.n !== undefined && <span className="font-normal text-muted"> ({num(r.n)} answers)</span>}
                </th>
                {plans.map((p) => (
                  <td key={p.id} className={clsx(td, 'tabular')}>
                    {p100(r.picks[p.id])}
                  </td>
                ))}
                <td className={clsx(td, 'tabular')}>{p100(Math.max(0, 1 - plans.reduce((s, p) => s + r.picks[p.id], 0)))}</td>
              </tr>
            ))}
            <tr>
              <th scope="row" className={clsx(td, 'text-left font-medium text-muted')}>
                {today}, all buyers
              </th>
              {plans.map((p) => (
                <td key={p.id} className={clsx(td, 'text-muted tabular')}>
                  {result.picksToday[p.id] === undefined ? 'Not sold' : p100(result.picksToday[p.id])}
                </td>
              ))}
              <td className={clsx(td, 'text-muted tabular')}>{p100(result.noneToday)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {result.switchPlan >= 0.01 && (
        <p className={clsx(lead, 'mt-4')}>
          About {p100(result.switchPlan)} of the buyers you win today would take a different plan: {p100(result.moveUp)} a dearer one, {p100(result.moveDown)} a cheaper one.
        </p>
      )}
      {result.noneThen < 0.995 && <p className={clsx(lead, 'mt-2')}>About {p100(result.room)} of the buyers who take a plan would still take it at a price 20% higher.</p>}
      <p className="mt-4 text-[14px] text-muted">These shares are estimated. They are the middle of the range, so read them as “about”.</p>
    </div>
  );
}

// ---- Why not ------------------------------------------------------------------------------------

export function WhyNot({ pack, plans, result, onAdd, onNoLimit }: { pack: Pack; plans: Plan[]; result: PackResult; onAdd: (featureId: string, planId: string) => void; onNoLimit: (planId: string) => void }) {
  const name = (id?: string) => pack.features.find((f) => f.id === id)?.name ?? 'a feature';
  const main = plans.find((p) => p.id === pack.surveyed) ?? plans[0];
  const byPrice = [...plans].sort((a, b) => b.price - a.price);
  /** Where a missing feature helps most: the plan in the survey, or the dearest one below it that lacks it. */
  const lacking = (id: string) => (!main.features.includes(id) ? main : byPrice.find((p) => p.price < main.price && !p.features.includes(id)));
  const capped = main.seatLimit !== null ? main : byPrice.find((p) => p.seatLimit !== null);
  const say = (r: Reason): [string, string] =>
    r.kind === 'price'
      ? ['Too expensive', 'Every plan costs more than they would pay.']
      : r.kind === 'doubt'
        ? ['Too cheap to trust', `${main.name} is at a price where they doubt the quality.`]
        : r.kind === 'must'
          ? [`Missing ${name(r.featureId)}`, 'They could pay for a plan, but it lacks this and they won’t buy without it.']
          : ['Too many users', 'They could pay for a plan, but have more users than it allows.'];
  if (result.noneThen < 0.005) return <p className={lead}>Nearly every buyer takes one of these plans.</p>;
  return (
    <div>
      <p className={lead}>About {Math.round(result.noneThen * 100)}% of buyers take none of these plans. This is what stops them.</p>
      <ul className="mt-5">
        {result.reasons
          .filter((r) => r.share >= 0.01)
          .slice(0, 8)
          .map((r) => {
            const [title, body] = say(r);
            const to = r.kind === 'must' && r.featureId ? lacking(r.featureId) : undefined;
            return (
              <li key={`${r.kind}-${r.featureId ?? ''}`} className="grid items-center gap-x-8 gap-y-2 border-t border-line py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(200px,auto)]">
                <span>
                  <span className="block text-[15px] font-semibold">{title}</span>
                  <span className="block text-[14px] leading-snug text-muted">{body}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="h-4 flex-1 rounded-[4px] bg-sunken" aria-hidden>
                    <span className="block h-full rounded-[4px] bg-ink-2" style={{ width: `${Math.max(1, r.share * 100)}%` }} />
                  </span>
                  <span className="w-11 text-right text-[15px] font-semibold tabular">{Math.round(r.share * 100)}%</span>
                </span>
                <span className="md:text-right">
                  {to && (
                    <Button size="sm" className="min-h-9" onClick={() => onAdd(r.featureId!, to.id)}>
                      Try it in {to.name}
                    </Button>
                  )}
                  {r.kind === 'seats' && capped && (
                    <Button size="sm" className="min-h-9" onClick={() => onNoLimit(capped.id)}>
                      Try {capped.name} without a limit
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
      </ul>
    </div>
  );
}

// ---- The market ---------------------------------------------------------------------------------

/** Moves one share and scales the others, so the mix always adds up. */
function rebalance(mix: SegmentMix, seg: Segment, value: number, open: Segment[]): SegmentMix {
  const others = open.filter((s) => s !== seg);
  const total = others.reduce((s, k) => s + mix[k], 0);
  const next = { ...mix, [seg]: value };
  for (const k of others) next[k] = total > 0 ? (mix[k] / total) * (1 - value) : (1 - value) / others.length;
  return next;
}

export function MarketSettings({ study, pack, answers, fit, change, onEditToday }: { study: Study; pack: Pack; answers: VWResponse[]; fit: Fit | null; change: Change; onEditToday: () => void }) {
  const id = useId();
  const mix = buyerMix(answers, pack.market.mix);
  const sizes = SEGMENTS.filter((s) => mix[s] > 0 || answers.some((r) => r.segment === s));
  const missing = SEGMENTS.filter((s) => !sizes.includes(s));
  const market = (patch: Partial<Pack['market']>) => change((p) => ({ ...p, market: { ...p.market, ...patch } }));
  const worth = pack.market.worth ?? ASSUMED.worth;
  const { split, typed } = splitToday(pack.today);
  const limited = pack.today.filter((p) => p.seatLimit !== null);
  const block = 'border-t border-line pt-5';
  const h3 = 'flex flex-wrap items-center gap-2.5 text-[16px] font-semibold';
  return (
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
      <section className={block}>
        <h3 className={h3}>
          Company sizes among your buyers <KindTag kind={pack.market.mix ? 'entered' : 'measured'} />
        </h3>
        {sizes.length > 1 ? (
          <>
            <p className={clsx(lead, 'mt-1')}>The mix in your answers. Change it if your real buyers differ.</p>
            <div className="mt-4 space-y-4">
              {sizes.map((s) => (
                <div key={s}>
                  <div className="flex justify-between text-[14px]">
                    <span className="font-medium">
                      {SEGMENT_LABEL[s]} <span className="font-normal text-muted">({SEGMENT_SIZE[s]})</span>
                    </span>
                    <span className="font-semibold tabular">{Math.round(mix[s] * 100)}%</span>
                  </div>
                  <Slider label={`Share of ${SEGMENT_LABEL[s]} buyers`} valueText={`${Math.round(mix[s] * 100)}%`} min={0} max={100} step={1} value={Math.round(mix[s] * 100)} onChange={(v) => market({ mix: rebalance(mix, s, v / 100, sizes) })} />
                </div>
              ))}
            </div>
            {pack.market.mix && (
              <button type="button" onClick={() => market({ mix: undefined })} className="mt-3 min-h-9 text-[14px] font-semibold text-pine underline underline-offset-4">
                Use the mix in the answers
              </button>
            )}
          </>
        ) : (
          <p className={clsx(lead, 'mt-1')}>Every answer comes from {SEGMENT_LABEL[sizes[0] ?? 'smb']} companies, so the result is only about them.</p>
        )}
        {missing.length > 0 && sizes.length > 1 && <p className="mt-3 text-[14px] text-muted">No answers yet from {missing.map((s) => SEGMENT_LABEL[s]).join(' or ')}.</p>}
      </section>

      <section className={block}>
        <h3 className={h3}>Users at a typical company</h3>
        <p className={clsx(lead, 'mt-1')}>
          This decides who outgrows a plan with a user limit{limited.length ? ` (${limited.map((p) => `${p.name}: ${seatsText(p.seatLimit).toLowerCase()}`).join(', ')})` : ''}.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {sizes.map((s) => (
            <NumberField key={s} id={`${id}-seats-${s}`} label={SEGMENT_LABEL[s]} hint={pack.market.seats?.[s] === undefined ? 'Assumed' : undefined} placeholder={String(ASSUMED.seats[s])} value={pack.market.seats?.[s]} min={1} max={1_000_000} error="1 or more." onCommit={(v) => market({ seats: { ...pack.market.seats, [s]: v } })} />
          ))}
        </div>
        <label className="mt-5 flex min-h-10 items-center gap-3 text-[15px]">
          <Switch checked={!!pack.market.perSeat} onChange={(v) => market({ perSeat: v || undefined })} label="Prices are for each user" />
          <span aria-hidden>Prices are for each user</span>
        </label>
        <p className="text-[14px] leading-relaxed text-muted">Turn this on if the survey asked about a price for each user. Larger companies then bring in more.</p>
      </section>

      <section className={block}>
        <h3 className={h3}>
          What a wanted feature is worth <KindTag kind={pack.market.worth === undefined ? 'assumed' : 'entered'} />
        </h3>
        <p className={clsx(lead, 'mt-1')}>Buyers who would pay more for a feature accept a price this much higher when a plan has it.</p>
        <div className="mt-4 flex items-center gap-4">
          <Slider label="What a wanted feature is worth" valueText={`${Math.round(worth * 100)}% of the price`} min={0} max={40} step={1} value={Math.round(worth * 100)} onChange={(v) => market({ worth: v / 100 })} />
          <span className="w-12 text-right text-[15px] font-semibold tabular">{Math.round(worth * 100)}%</span>
        </div>
        {pack.market.worth !== undefined && (
          <button type="button" onClick={() => market({ worth: undefined })} className="mt-2 min-h-9 text-[14px] font-semibold text-pine underline underline-offset-4">
            Back to {ASSUMED.worth * 100}%
          </button>
        )}
      </section>

      {pack.today.length > 1 && (
        <section className={block}>
          <h3 className={h3}>
            Who takes which plan {pack.unsold ? 'in your first idea' : 'today'} <KindTag kind={typed ? 'entered' : 'assumed'} />
          </h3>
          <p className={clsx(lead, 'mt-1')}>
            {typed ? `${pack.today.map((p) => `${p.name} ${Math.round(split[p.id] * 100)}%`).join(', ')} of new customers.` : 'An even split, because the real one isn’t filled in. It has a large effect on the result.'}
          </p>
          {fit && poorFit(fit) && (
            <p className="mt-3 rounded-[10px] bg-dear-wash p-3 text-[14px] leading-relaxed text-dear-deep ring-1 ring-dear-line">
              The answers don’t fit this split. The closest match is {pack.today.map((p) => `${p.name} ${Math.round(fit.got[p.id] * 100)}%`).join(', ')}. Check the prices and which plan the survey asked about.
            </p>
          )}
          {!pack.unsold && (
            <Button className="mt-4 h-10" onClick={onEditToday}>
              {typed ? 'Change the split' : 'Fill in the split'}
            </Button>
          )}
        </section>
      )}
      {study.sample && <p className="text-[14px] text-muted lg:col-span-2">The example starts from simulated answers.</p>}
    </div>
  );
}
