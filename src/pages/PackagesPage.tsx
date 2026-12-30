import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StageTeaser, useProject } from '../components/project';
import { Segmented } from '../components/ui';
import { num } from '../logic/format';
import { changeText, hasUnsaved, openOption, setToday, startPack, surveyedPlan, triedPlans, withAsked } from '../logic/pack';
import { buyersFrom, comparePlans } from '../logic/packModel';
import { projectHref } from '../logic/project';
import type { Pack, Study } from '../logic/types';
import { computeTrimmed, computeVW } from '../logic/vanWestendorp';
import { joinLists } from '../logic/team';
import { useStore } from '../store/useStore';
import { ComparePlans, NoOptions } from './packages/ComparePlans';
import { pricer, SpanBar, verdictText } from './packages/parts';
import { PlansForm, type PlansDraft } from './packages/PlansForm';
import { TryPlans } from './packages/TryPlans';
import { startOfPage } from '../lib/startOfPage';
import { exampleStudy } from './RangePage';

/** Plans: what is sold now, a change to try, and the options worth keeping. All of it runs on the project's own answers. */
export function PackagesPage() {
  const study = useProject();
  if (!study || study.responses.length === 0) return <EmptyPackages study={study} />;
  return <Packages key={study.id} study={study} />;
}

function Packages({ study }: { study: Study }) {
  const updatePack = useStore((s) => s.updatePack);
  const toast = useStore((s) => s.toast);
  const trim = useStore((s) => s.settings.defaults.trimOutliers);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const range = useMemo(() => (trim ? computeTrimmed(study.responses) : computeVW(study.responses)), [study.responses, trim]);
  const pack = study.pack;
  const compare = params.get('view') === 'compare';

  // A link from search can open a saved option.
  const wanted = params.get('option');
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || handled.current === wanted) return;
    handled.current = wanted;
    const before = pack;
    const o = before?.options.find((x) => x.id === wanted);
    setParams({}, { replace: true });
    if (!before || !o || before.opened === wanted) return;
    updatePack(study.id, (p) => (p ? openOption(p, wanted) : p));
    if (hasUnsaved(before)) toast(`Opened “${o.name}”. The change you had not saved is gone.`, 'info', { label: 'Undo', run: () => updatePack(study.id, () => before) });
  }, [wanted, pack, setParams, study.id, toast, updatePack]);

  if (!pack || editing || !pack.today.length)
    return (
      <div>
        <header className="mb-7 max-w-[680px]">
          <h1 className="font-display text-[clamp(28px,3.1vw,42px)] leading-[1.1] tracking-[-0.03em]">{pack ? 'What you sell today' : 'What do you sell today?'}</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
            {pack
              ? 'Correct your plans here. Options you saved keep their changes.'
              : `One plan and its price is enough. Then try another price or another set of plans on the ${num(study.responses.length)} ${study.sample ? 'simulated buyers' : study.responses.length === 1 ? 'buyer' : 'buyers'} who answered.`}
          </p>
        </header>
        <PlansForm
          study={study}
          pack={pack}
          range={range}
          submitLabel={pack ? 'Save plans' : 'Try a change'}
          onCancel={
            pack
              ? () => {
                  setEditing(false);
                  startOfPage();
                }
              : undefined
          }
          onSubmit={(d: PlansDraft) => {
            updatePack(study.id, (p): Pack => {
              const extra = { surveyed: d.surveyed, unsold: d.unsold || undefined };
              if (p) return setToday(p, d.was ? joinLists(d.was, d.today, p.today) : d.today, extra);
              const main = d.today.find((x) => x.id === d.surveyed) ?? d.today[0];
              return withAsked(startPack(d.today, d.surveyed, range.opp ?? main.price * 1.1, { ...(d.unsold ? { unsold: true } : {}), ...(d.features ? { features: d.features } : {}), ...(d.perSeat ? { market: { perSeat: true } } : {}) }), study.asks);
            });
            setEditing(false);
            startOfPage();
          }}
        />
      </div>
    );

  return (
    <div>
      {(pack.options.length > 0 || compare) && (
        <div className="mb-7">
          <Segmented
            value={compare ? 'compare' : 'try'}
            onChange={(v) => setParams(v === 'compare' ? { view: v } : {}, { replace: true })}
            options={[
              { value: 'try', label: 'Try a change' },
              { value: 'compare', label: `Compare options (${pack.options.length})` },
            ]}
          />
        </div>
      )}
      {compare ? (
        pack.options.length ? (
          <ComparePlans study={study} pack={pack} />
        ) : (
          <NoOptions study={study} />
        )
      ) : (
        <TryPlans
          study={study}
          pack={pack}
          range={range}
          onEditToday={() => {
            setEditing(true);
            startOfPage();
          }}
        />
      )}
    </div>
  );
}

function EmptyPackages({ study }: { study: Study | undefined }) {
  const example = exampleStudy();
  const figure = useMemo(() => {
    const pack = example?.pack;
    if (!example || !pack) return null;
    const main = surveyedPlan(pack)!;
    const next = triedPlans(pack).find((p) => p.id === main.id) ?? main;
    const price = next.price === main.price ? Math.round(main.price * 1.15) : next.price;
    const { revenue } = comparePlans(buyersFrom(example.responses), pack, pack.today.map((p) => (p.id === main.id ? { ...p, price } : p)));
    return revenue ? { main, price, revenue, m: pricer(example) } : null;
  }, [example]);
  return (
    <StageTeaser
      title="Try other prices and plans on your buyers"
      body={
        <p>
          Once people answer, every answer becomes one buyer. Raise a price, add a plan or move a feature, and see whether revenue goes up or down and who stops buying.
          {study?.pack ? ' The plans you entered are kept.' : ''}
        </p>
      }
      action={
        <Link to={study ? projectHref(study.id, 'ask') : '/projects/new/ask'} className="press inline-flex h-11 items-center rounded-[10px] bg-pine px-5 text-[15px] font-semibold text-white hover:bg-pine-deep">
          Get answers first
        </Link>
      }
      exampleTo={example ? projectHref(example.id, 'packages') : '/example'}
    >
      {figure && (
        <div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[10px] border border-line p-4">
              <span className="block text-[14px] text-muted">Today</span>
              <span className="block text-[15px] font-medium">{figure.main.name}</span>
              <span className="mt-1 block text-[26px] leading-none font-semibold tabular">{figure.m(figure.main.price)}</span>
            </div>
            <div className="rounded-[10px] border border-ink p-4">
              <span className="block text-[14px] text-muted">Option A</span>
              <span className="block text-[15px] font-medium">{figure.main.name}</span>
              <span className="mt-1 block text-[26px] leading-none font-semibold tabular">{figure.m(figure.price)}</span>
            </div>
          </div>
          <p className="mt-5 text-[17px] font-semibold">{verdictText(figure.revenue)}</p>
          <p className="mt-0.5 mb-3 text-[14px] text-ink-2">Revenue from new buyers: {changeText(figure.revenue)}.</p>
          <SpanBar span={figure.revenue} />
        </div>
      )}
    </StageTeaser>
  );
}
