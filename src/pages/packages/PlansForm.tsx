import { Plus, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button, FieldError, Input, Label, Segmented, Switch } from '../../components/ui';
import { currencySymbol } from '../../logic/format';
import { newPlan, planProblems, suggestedPlans } from '../../logic/pack';
import { MAX_PLANS } from '../../logic/packModel';
import type { Pack, PackFeature, Plan, Study } from '../../logic/types';
import type { VWResult } from '../../logic/vanWestendorp';
import { PageReader } from './PageReader';
import { per } from './parts';

interface Row {
  id: string;
  name: string;
  price: string;
  seats: string;
  share: string;
  features: string[];
}
const text = (v: number | null | undefined) => (v === null || v === undefined || v === 0 ? '' : String(v));
const toRow = (p: Plan): Row => ({ id: p.id, name: p.name, price: text(p.price), seats: text(p.seatLimit), share: text(p.share), features: p.features });
const count = (s: string) => {
  const n = Number(s);
  return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};
const toPlan = (r: Row): Plan => {
  const seats = count(r.seats);
  const share = count(r.share);
  return { id: r.id, name: r.name.trim(), price: count(r.price) ?? 0, seatLimit: seats ? Math.max(1, Math.round(seats)) : null, features: r.features, ...(share ? { share } : {}) };
};

export interface PlansDraft {
  /** The plans when the form opened. Someone else may have changed them since. */
  was?: Plan[];
  today: Plan[];
  surveyed: string;
  unsold: boolean;
  /** Read from a pricing page. */
  features?: PackFeature[];
  perSeat?: boolean;
}

/**
 * What a company sells now. One plan with a price is enough to start. Anything else is optional and
 * can be filled in later.
 */
export function PlansForm({ study, pack, range, start, submitLabel, onSubmit, onCancel }: { study: Study; pack?: Pack; range: VWResult; start?: Plan[]; submitLabel: string; onSubmit: (d: PlansDraft) => void; onCancel?: () => void }) {
  const base = useId();
  const [unsold, setUnsold] = useState(!!pack?.unsold);
  const first = (): Row[] => (pack?.today ?? start ?? [newPlan({ name: study.product.slice(0, 40), price: study.rec?.currentPrice ?? 0 })]).map(toRow);
  const [rows, setRows] = useState<Row[]>(first);
  const [was] = useState(pack?.today);
  const [surveyed, setSurveyed] = useState(pack?.surveyed ?? rows[0].id);
  const [more, setMore] = useState(rows.some((r) => r.seats !== ''));
  const [tried, setTried] = useState(false);
  const [read, setRead] = useState<{ features: PackFeature[]; perSeat: boolean } | null>(null);
  const errors = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const main = rows.some((r) => r.id === surveyed) ? surveyed : (rows[0]?.id ?? '');
  const plans = rows.map(toPlan);
  const problems = planProblems(plans);
  const named = (r: Row) => r.name.trim().toLowerCase();
  const nameProblem = (r: Row, i: number) => (!named(r) ? 'Give this plan a name.' : rows.slice(0, i).some((x) => named(x) === named(r)) ? 'Another plan has this name.' : undefined);
  const priceProblem = (r: Row) => (count(r.price) ? undefined : 'Set a price above zero.');
  const shares = rows.map((r) => count(r.share));
  const total = shares.reduce<number>((s, v) => s + (v ?? 0), 0);
  const some = shares.some((v) => v !== undefined);
  const set = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const many = rows.length > 1;

  const switchTo = (next: boolean) => {
    setUnsold(next);
    // Suggest plans only when nothing has been typed yet.
    if (next && !pack && rows.every((r) => !r.price)) {
      const best = range.opp ?? 50;
      const ideas = suggestedPlans(range.pmc ?? best * 0.6, best, range.pme ?? best * 1.6).map(toRow);
      setRows(ideas);
      setSurveyed(ideas[1].id);
    }
  };
  const submit = () => {
    setTried(true);
    if (problems.length) {
      // Straight to the first field that needs a change.
      window.setTimeout(() => (list.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? errors.current)?.focus(), 0);
      return;
    }
    // A split only helps when every plan has one.
    const complete = !unsold && many && shares.every((v) => v !== undefined);
    onSubmit({ was, today: plans.map(({ share, ...p }) => (complete ? { ...p, share: share! } : p)), surveyed: main, unsold, ...(read ? { features: read.features.filter((f) => plans.some((p) => p.features.includes(f.id))), perSeat: read.perSeat } : {}) });
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="max-w-[760px]"
    >
      {!pack && (
        <PageReader
          study={study}
          onFound={({ plans: found, features, perSeat }) => {
            const next = found.map(toRow);
            const best = range.opp ?? study.rec?.currentPrice ?? 0;
            const named = next.find((r) => study.product.toLowerCase().includes(r.name.toLowerCase()));
            // The survey was most likely about the plan it names, or the one priced closest to the answers.
            const nearest = found.reduce((a, b) => (Math.abs(b.price - best) < Math.abs(a.price - best) ? b : a));
            setRows(next);
            setSurveyed(named?.id ?? nearest.id);
            setMore(next.some((r) => r.seats !== ''));
            setUnsold(false);
            setTried(false);
            setRead({ features, perSeat });
          }}
        />
      )}
      <Segmented
        value={unsold ? 'idea' : 'sold'}
        onChange={(v) => switchTo(v === 'idea')}
        options={[
          { value: 'sold', label: 'We sell this today' },
          { value: 'idea', label: 'Not on sale yet' },
        ]}
      />
      {unsold && <p className="mt-3 text-[15px] text-ink-2">{pack ? 'These plans are the starting point that changes are compared with.' : 'Here are three plans around your accepted range. Change them to your own idea.'}</p>}

      <ul ref={list} className="mt-5 space-y-3">
        {rows.map((r, i) => {
          const label = r.name.trim() || `Plan ${i + 1}`;
          const badName = tried ? nameProblem(r, i) : undefined;
          const badPrice = tried ? priceProblem(r) : undefined;
          return (
            <li key={r.id} className="rounded-[10px] border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                  <div>
                    <Label htmlFor={`${base}-name-${r.id}`}>Plan name</Label>
                    <Input id={`${base}-name-${r.id}`} className="h-10 text-[15px]" maxLength={40} placeholder="Pro" value={r.name} invalid={!!badName} onChange={(e) => set(r.id, { name: e.target.value })} />
                    <FieldError>{badName}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor={`${base}-price-${r.id}`}>Price {per(study)}</Label>
                    <Input id={`${base}-price-${r.id}`} type="number" inputMode="decimal" min={0} step="any" className="h-10 text-[15px] tabular" prefix={currencySymbol(study.currency)} value={r.price} invalid={!!badPrice} onChange={(e) => set(r.id, { price: e.target.value })} />
                    <FieldError>{badPrice}</FieldError>
                  </div>
                </div>
                {many && (
                  <button type="button" aria-label={`Remove ${label}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} className="mt-[26px] flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink">
                    <X size={18} />
                  </button>
                )}
              </div>
              {(more || (many && !unsold)) && (
                <div className="mt-3 grid items-end gap-3 sm:grid-cols-2">
                  {many && !unsold && (
                    <div>
                      <Label htmlFor={`${base}-share-${r.id}`} hint="Optional">
                        Of 100 new customers, how many take it?
                      </Label>
                      <Input id={`${base}-share-${r.id}`} type="number" inputMode="numeric" min={0} max={100} className="h-10 text-[15px] tabular" value={r.share} onChange={(e) => set(r.id, { share: e.target.value })} />
                    </div>
                  )}
                  {more && (
                    <div>
                      <Label htmlFor={`${base}-seats-${r.id}`} hint="Empty means none">
                        User limit
                      </Label>
                      <Input id={`${base}-seats-${r.id}`} type="number" inputMode="numeric" min={1} className="h-10 text-[15px] tabular" placeholder="None" value={r.seats} onChange={(e) => set(r.id, { seats: e.target.value })} />
                    </div>
                  )}
                </div>
              )}
              {read && r.features.length > 0 && (
                <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
                  <span className="font-semibold">Features: </span>
                  {r.features.flatMap((id) => read.features.find((f) => f.id === id)?.name ?? []).join(', ')}
                </p>
              )}
              {many && (
                <label className="mt-3 flex min-h-8 cursor-pointer items-center gap-2.5 text-[14px] text-ink-2">
                  <input type="radio" name={`${base}-surveyed`} checked={main === r.id} onChange={() => setSurveyed(r.id)} className="h-4 w-4 accent-pine" />
                  The survey asked about this plan
                </label>
              )}
            </li>
          );
        })}
      </ul>

      {read && read.features.length > 0 && <p className="mt-3 text-[14px] text-muted">You can correct the features on the next screen.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="button" variant="secondary" disabled={rows.length >= MAX_PLANS} icon={<Plus size={16} />} onClick={() => setRows((rs) => [...rs, toRow(newPlan())])}>
          Add a plan
        </Button>
        <label className="flex min-h-10 items-center gap-2.5 text-[14px] text-ink-2">
          <Switch checked={more} onChange={setMore} label="Some plans have a user limit" />
          <span aria-hidden>Some plans have a user limit</span>
        </label>
      </div>
      {many && !unsold && (
        <p className="mt-4 max-w-[64ch] text-[14px] leading-relaxed text-muted">
          {some && shares.some((v) => v === undefined)
            ? 'Fill in the split for every plan, or it won’t be used.'
            : some && Math.round(total) !== 100
              ? `The split adds up to ${Math.round(total * 10) / 10}. It is scaled to 100.`
              : some
                ? 'The comparison starts from this split.'
                : 'Without a split, the comparison assumes your plans sell equally. The real split makes the result much better.'}
        </p>
      )}

      <div ref={errors} tabIndex={-1} role="alert" className="mt-4 outline-none">
        {tried && !rows.some((r, i) => nameProblem(r, i) || priceProblem(r)) && problems.map((p) => <FieldError key={p}>{p}</FieldError>)}
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        <Button type="submit" variant="primary" size="lg">
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" size="lg" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
