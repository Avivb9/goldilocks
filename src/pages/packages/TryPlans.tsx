import clsx from 'clsx';
import { RotateCcw, Save } from 'lucide-react';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FactNumber, FactTable } from '../../components/facts';
import { NumberField } from '../../components/NumberField';
import { OnRequest } from '../../components/OnRequest';
import { Button, FieldError, Input, Label, Modal, Slider, Textarea } from '../../components/ui';
import { currencySymbol, num, relChange, roundPrice, signedPct } from '../../logic/format';
import { changePlan, changesFrom, comparedWith, DRAFT_NAME, hasUnsaved, openedOption, packFacts, planNotes, resetDraft, samePlans, saveOpened, saveOption, seatsText, shareText, suggestName, surveyedPlan, triedPlans } from '../../logic/pack';
import { buyersFrom, comparePlans, FEW_ANSWERS, fitToday, poorFit, type PackResult } from '../../logic/packModel';
import { projectHref } from '../../logic/project';
import { SEGMENT_LABEL, SEGMENTS, type Pack, type Plan, type Study } from '../../logic/types';
import { MIN_ANSWERS, type VWResult } from '../../logic/vanWestendorp';
import { useStore } from '../../store/useStore';
import { ChangesAlone, FeatureTable, MarketSettings, PriceSweepChart, WhoBuys, WhyNot } from './details';
import { per, pricer, PriceTrack, SpanBar, todayName, verdictText } from './parts';

export const optionsHref = (id: string) => `${projectHref(id, 'packages')}?view=compare`;

/** A slider that covers the prices worth trying, in steps a person would use. */
function priceScale(prices: number[]): { min: number; max: number; step: number } {
  const hi = Math.max(...prices) * 1.6;
  const lo = Math.min(...prices) * 0.5;
  const step = hi <= 12 ? 0.1 : hi <= 40 ? 0.5 : hi <= 600 ? 1 : hi <= 6000 ? 10 : 10 ** Math.floor(Math.log10(hi) - 2);
  const round = (v: number, f: (x: number) => number) => Number((f(v / step) * step).toFixed(2));
  return { min: Math.max(step, round(lo, Math.floor)), max: round(hi, Math.ceil), step };
}

export function TryPlans({ study, pack, range, onEditToday }: { study: Study; pack: Pack; range: VWResult; onEditToday: () => void }) {
  const updatePack = useStore((s) => s.updatePack);
  const toast = useStore((s) => s.toast);
  const trim = useStore((s) => s.settings.defaults.trimOutliers);
  const [picked, setPicked] = useState(pack.surveyed);
  const [saving, setSaving] = useState(false);
  const [askMarket, setAskMarket] = useState(0);

  const change = useCallback((fn: (p: Pack) => Pack) => updatePack(study.id, (p) => (p ? fn(p) : p)), [study.id, updatePack]);
  /** For changes that throw something away. */
  const changeWithUndo = useCallback(
    (fn: (p: Pack) => Pack, message: string) => {
      const before = useStore.getState().studies.find((s) => s.id === study.id)?.pack;
      change(fn);
      toast(message, 'info', { label: 'Undo', run: () => updatePack(study.id, () => before) });
    },
    [change, study.id, toast, updatePack],
  );

  const m = pricer(study);
  const answers = buyersFrom(study.responses, trim);
  const plans = triedPlans(pack);
  const opened = openedOption(pack);
  const name = opened?.name ?? DRAFT_NAME;
  const unsaved = hasUnsaved(pack);
  const same = samePlans(plans, pack.today);

  // The slider moves at once. The comparison follows as soon as it is worked out.
  const shown = useDeferredValue(pack);
  const shownPlans = triedPlans(shown);
  const result = useMemo(() => comparePlans(answers, shown, triedPlans(shown)), [answers, shown]);
  const facts = useMemo(() => packFacts(study, shown, answers, result), [study, shown, answers, result]);
  const fact = (key: string) => facts.find((f) => f.key === key)!;
  const changes = useMemo(() => changesFrom(shown, triedPlans(shown), pricer(study)), [shown, study]);

  const selected = plans.find((p) => p.id === picked) ?? plans.find((p) => p.id === pack.surveyed) ?? plans[0];
  const main = surveyedPlan(pack);
  const fit = useMemo(() => fitToday(answers, shown), [answers, shown]);
  const accepted: [number, number] | null = range.pmc !== null && range.pme !== null ? [range.pmc, range.pme] : null;

  return (
    <div>
      <header className="max-w-[720px]">
        <h1 className="font-display text-[clamp(28px,3.1vw,42px)] leading-[1.1] tracking-[-0.03em]">Try a change before you make it</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
          Each of your <FactNumber fact={fact('buyers')} /> {study.sample ? 'simulated answers' : 'answers'} is one buyer. They pick the plan that suits them, or none, first with {pack.unsold ? 'your first idea' : 'today’s plans'} and then with your change.
        </p>
      </header>

      {study.responses.length < MIN_ANSWERS && (
        <p className="mt-5 max-w-[720px] rounded-[10px] bg-dear-wash p-4 text-[15px] leading-relaxed text-dear-deep ring-1 ring-dear-line">
          Too early to decide. You have {num(study.responses.length)} of {MIN_ANSWERS} answers, so these ranges will still move.
        </p>
      )}

      <div className="mt-7 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="pack-today" className="rounded-[10px] border border-line bg-surface p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="pack-today" className="font-display text-[22px] leading-tight">
              {todayName(pack)}
            </h2>
            <button type="button" onClick={onEditToday} className="-my-2 min-h-10 text-[14px] font-semibold text-pine underline underline-offset-4">
              Edit
            </button>
          </div>
          <ul className="mt-3">
            {pack.today.map((p) => (
              <li key={p.id} className="flex min-h-14 items-center justify-between gap-3 border-t border-line py-2">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{p.name}</span>
                  {p.seatLimit !== null && <span className="block text-[13px] text-muted">{seatsText(p.seatLimit)}</span>}
                </span>
                <span className="text-[18px] font-semibold tabular">{m(p.price)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-muted">{study.billing === 'annual' ? 'Yearly' : 'Monthly'} prices{pack.market.perSeat ? ' for each user' : ''}.</p>
          {poorFit(fit) && (
            <p className="mt-3 border-t border-line pt-3 text-[14px] leading-relaxed text-ink-2">
              The answers don’t match who takes which plan {pack.unsold ? 'here' : 'today'}, so read the result with care.{' '}
              <button type="button" onClick={() => setAskMarket((n) => n + 1)} className="font-semibold text-pine underline underline-offset-4">
                See the difference
              </button>
            </p>
          )}
        </section>

        <section aria-labelledby="pack-option" className="rounded-[10px] border border-ink bg-surface p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="pack-option" className="font-display text-[22px] leading-tight break-words">
              {name}
            </h2>
            {(!same || opened) && (
              <button type="button" onClick={() => changeWithUndo(resetDraft, 'Back to the plans you started from.')} className="-my-2 flex min-h-10 shrink-0 items-center gap-1.5 text-[14px] font-semibold text-pine">
                <RotateCcw size={14} aria-hidden /> <span className="underline underline-offset-4">Start over</span>
              </button>
            )}
          </div>
          <ul className="mt-3">
            {plans.map((p) => (
              <OptionRow
                key={p.id}
                pack={pack}
                plan={p}
                study={study}
                m={m}
                active={p.id === selected?.id}
                only={plans.length === 1}
                accepted={p.id === main?.id ? accepted : null}
                best={p.id === main?.id ? range.opp : null}
                onPick={() => setPicked(p.id)}
                onPrice={(price) => change((x) => changePlan(x, p.id, { price }))}
              />
            ))}
          </ul>
          <Dropped pack={pack} plans={plans} />
        </section>

        <Result className="md:col-span-2 xl:col-span-1" result={result} same={samePlans(shownPlans, shown.today)} fact={fact} study={study} pack={shown} name={name}>
          {opened && unsaved && (
            <Button
              variant="primary"
              size="lg"
              icon={<Save size={16} />}
              onClick={() => {
                changeWithUndo(saveOpened, `Saved the change to “${opened.name}”.`);
              }}
            >
              Save the change
            </Button>
          )}
          {(!opened || unsaved) && !same && (
            <Button variant={opened ? 'secondary' : 'primary'} size="lg" icon={opened ? undefined : <Save size={16} />} onClick={() => setSaving(true)}>
              {opened ? 'Save as a new option' : 'Save as an option'}
            </Button>
          )}
        </Result>
      </div>

      <div className="mt-10 space-y-3">
        <OnRequest title="Change plans, features and user limits" note={pack.features.length ? `${num(pack.features.length)} features, ${plans.length} ${plans.length === 1 ? 'plan' : 'plans'}` : 'List your features to try moving them between plans.'}>
          {() => <FeatureTable study={study} pack={pack} answers={answers} change={change} changeWithUndo={changeWithUndo} />}
        </OnRequest>
        <OnRequest title="Revenue at every price" note={plans.length > 1 ? 'One plan’s price moves, the rest stays as it is.' : 'What happens as the price moves up or down.'}>
          {() => <PriceSweepChart study={study} pack={shown} answers={answers} planId={selected?.id ?? ''} accepted={accepted} onPlan={setPicked} onUse={(id, price) => change((x) => changePlan(x, id, { price }))} />}
        </OnRequest>
        {changes.length > 1 && (
          <OnRequest title="What each change does alone" note={`${changes.length} changes from ${pack.unsold ? 'your first idea' : 'today'}.`}>
            {() => <ChangesAlone pack={shown} answers={answers} changes={changes} />}
          </OnRequest>
        )}
        <OnRequest title="Who buys which plan" note="By company size.">
          {() => <WhoBuys pack={shown} plans={shownPlans} result={result} />}
        </OnRequest>
        <OnRequest title="Why the others don’t buy" note={result.noneThen > 0.005 ? `${Math.round(result.noneThen * 100)}% of buyers take no plan.` : 'Nearly everyone takes a plan.'}>
          {() => (
            <WhyNot
              pack={shown}
              plans={shownPlans}
              result={result}
              onNoLimit={(planId) => change((x) => changePlan(x, planId, { seatLimit: null }))}
              onAdd={(featureId, planId) => change((x) => changePlan(x, planId, { features: [...(triedPlans(x).find((p) => p.id === planId)?.features ?? []), featureId] }))}
            />
          )}
        </OnRequest>
        <OnRequest title="Your market" asked={askMarket} note="Company sizes, users per company and what a feature is worth.">
          {() => <MarketSettings study={study} pack={pack} answers={answers} fit={fit} change={change} onEditToday={onEditToday} />}
        </OnRequest>
        <OnRequest title="Where these numbers come from" note="Every number, marked measured, estimated, typed in or assumed.">
          {() => <FactTable facts={facts} />}
        </OnRequest>
      </div>

      <SaveOption
        open={saving}
        start={saving ? suggestName(pack, plans, m) : ''}
        onClose={() => setSaving(false)}
        onSave={(title, note) => {
          change((p) => saveOption(p, title, note));
          setSaving(false);
          toast(`Saved “${title}”`, 'success', { label: 'Compare options', href: optionsHref(study.id) });
        }}
      />
    </div>
  );
}

/** One plan in the option. The one being changed shows its slider. */
function OptionRow({ pack, plan, study, m, active, only, accepted, best, onPick, onPrice }: { pack: Pack; plan: Plan; study: Study; m: (v: number) => string; active: boolean; only: boolean; accepted: [number, number] | null; best: number | null; onPick: () => void; onPrice: (v: number) => void }) {
  const today = pack.today.find((p) => p.id === plan.id);
  const notes = planNotes(pack, plan, m);
  // The scale follows where the plan started, so it stays still while someone drags.
  const from = today?.price ?? plan.price;
  const scale = useMemo(() => priceScale([from, ...(accepted ?? [from * 0.9, from * 1.5])]), [from, accepted?.[0], accepted?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = `price-${plan.id}`;
  const start = best === null ? null : roundPrice(best);
  return (
    <li className="border-t border-line py-2">
      <div className="flex min-h-10 items-center justify-between gap-3">
        {only || active ? (
          <span className="min-w-0 truncate text-[15px] font-semibold">{plan.name}</span>
        ) : (
          <button type="button" onClick={onPick} className="min-h-10 min-w-0 truncate text-left text-[15px] font-medium underline decoration-ink/40 decoration-dotted underline-offset-4 hover:decoration-solid">
            {plan.name}
            <span className="sr-only">, change the price</span>
          </button>
        )}
        <span className="flex items-baseline gap-2.5">
          {today && plan.price !== today.price && <span className="text-[13px] font-medium text-muted tabular">{signedPct(relChange(plan.price, today.price), 0)}</span>}
          <span className={clsx('font-semibold tabular', active ? 'text-[26px] leading-none' : 'text-[18px]')}>{m(plan.price)}</span>
        </span>
      </div>
      {notes.length > 0 && <p className="text-[13px] leading-snug text-muted">{notes.join(' · ')}</p>}
      {active && (
        <div className="pt-2 pb-3">
          <Slider label={`Price of ${plan.name}`} valueText={`${m(plan.price)} ${per(study)}`} min={scale.min} max={Math.max(scale.max, plan.price)} step={scale.step} value={plan.price} onChange={onPrice} />
          <PriceTrack min={scale.min} max={Math.max(scale.max, plan.price)} range={accepted} today={today?.price ?? null} label={`${todayName(pack)}, ${today ? m(today.price) : ''}`} />
          <div className="mt-3 max-w-[200px]">
            <NumberField id={id} label="Or type a price" suffix={study.billing === 'annual' ? '/ year' : '/ month'} value={plan.price} prefix={currencySymbol(study.currency)} min={0.01} max={1_000_000} error="Enter a price above zero." onCommit={(v) => v !== undefined && onPrice(v)} />
          </div>
          {start !== null && start !== plan.price && (
            <p className="mt-2 text-[14px] text-muted">
              The answers point to {m(start)}.{' '}
              <button type="button" onClick={() => onPrice(start)} className="font-semibold text-pine underline underline-offset-4">
                Use {m(start)}
              </button>
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Dropped({ pack, plans }: { pack: Pack; plans: Plan[] }) {
  const gone = pack.today.filter((t) => !plans.some((p) => p.id === t.id));
  if (!gone.length) return null;
  return <p className="border-t border-line pt-3 text-[14px] text-muted">Without {gone.map((p) => p.name).join(' and ')}.</p>;
}

/** One result: more or less revenue, and who leaves. */
function Result({ className, result, same, fact, study, pack, name, children }: { className?: string; result: PackResult; same: boolean; fact: (key: string) => Parameters<typeof FactNumber>[0]['fact']; study: Study; pack: Pack; name: string; children: React.ReactNode }) {
  const then = pack.unsold ? 'your first idea' : 'today';
  if (same)
    return (
      <section aria-labelledby="pack-result" className={clsx('rounded-[10px] border border-line bg-sunken p-5', className)}>
        <h2 id="pack-result" className="font-display text-[22px] leading-tight">
          Nothing changed yet
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Move the price. You will see here whether revenue goes up or down, and who stops buying.</p>
        <div className="mt-5 flex flex-wrap gap-3 empty:hidden">{children}</div>
      </section>
    );
  const sizes = SEGMENTS.filter((s) => result.bySize[s].answers > 0);
  const few = sizes.filter((s) => result.bySize[s].answers < FEW_ANSWERS);
  return (
    <section aria-labelledby="pack-result" className={clsx('rounded-[10px] border border-line bg-surface p-5', className)}>
      <h2 id="pack-result" role="status" className="font-display text-[26px] leading-tight tracking-[-0.01em]">
        {result.revenue ? verdictText(result.revenue) : 'Nothing to compare with'}
      </h2>
      {result.revenue ? (
        <>
          <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
            Revenue from new buyers with {name}: <FactNumber fact={fact('revenue')} />
            {comparedWith(result.revenue, then)}.
          </p>
          <div className="mt-4">
            <SpanBar span={result.revenue} />
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
          None of these buyers would take {pack.unsold ? 'your first idea' : 'today’s plans'}. Check the prices under {todayName(pack)}. With {name}, {Math.round((1 - result.noneThen) * 100)}% would buy.
        </p>
      )}
      <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-1">
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-[16px] font-semibold">Who leaves</h3>
          <p className="mt-1 text-[15px] leading-relaxed text-ink-2">
            <FactNumber fact={fact('leave')} /> of the buyers you win {pack.unsold ? 'with your first idea' : 'today'}.
            {result.join.high >= 0.015 && <> New buyers add {shareText(result.join)}.</>}
          </p>
        </div>
        {sizes.length > 1 && (
          <dl className="mt-3 md:mt-5 md:border-t md:border-line md:pt-4 xl:mt-3 xl:border-t-0 xl:pt-0">
            {sizes.map((s) => (
              <div key={s} className="flex items-baseline justify-between gap-4 py-1 text-[14px]">
                <dt>
                  {SEGMENT_LABEL[s]}
                  {few.includes(s) && <span className="text-muted"> ({num(result.bySize[s].answers)} answers)</span>}
                </dt>
                <dd className="font-semibold tabular">{result.bySize[s].buyToday === 0 ? 'none buy today' : shareText(result.bySize[s].leave)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {few.length > 0 && <p className="mt-2 text-[13px] leading-snug text-muted">Under {FEW_ANSWERS} answers from one size says little about it.</p>}
      <div className="mt-5 flex flex-wrap gap-3 empty:hidden">{children}</div>
      {study.sample && <p className="mt-4 text-[13px] text-muted">Sample data for an invented company.</p>}
    </section>
  );
}

function SaveOption({ open, start, onClose, onSave }: { open: boolean; start: string; onClose: () => void; onSave: (name: string, note: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Save as an option" description="You can put up to three options next to each other and compare them." width="max-w-md">
      {open && <SaveForm start={start} onClose={onClose} onSave={onSave} />}
    </Modal>
  );
}

function SaveForm({ start, onClose, onSave }: { start: string; onClose: () => void; onSave: (name: string, note: string) => void }) {
  const [name, setName] = useState(start);
  const [note, setNote] = useState('');
  const bad = !name.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!bad) onSave(name.trim(), note);
      }}
    >
      <Label htmlFor="option-name">Name</Label>
      <Input id="option-name" autoFocus className="h-10 text-[15px]" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} />
      <FieldError>{bad ? 'Give the option a name.' : undefined}</FieldError>
      <div className="mt-4">
        <Label htmlFor="option-note" hint="Optional">
          What is the idea?
        </Label>
        <Textarea id="option-note" rows={2} className="text-[15px]" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={bad}>
          Save option
        </Button>
      </div>
    </form>
  );
}
