import clsx from 'clsx';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Download, FileUp } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AcceptanceChart } from '../components/AcceptanceChart';
import { StageTeaser, useProject } from '../components/project';
import { ImportCsvModal } from '../components/study';
import { Button, IconButton, Switch } from '../components/ui';
import { VWChart } from '../components/VWChart';
import { downloadText, responsesToCsv } from '../logic/csv';
import { money, niceTicks, num, relativeTime, slugify, typedPrice } from '../logic/format';
import { knownFeatures } from '../logic/pack';
import { NEW_PROJECT, projectHref, rangeOf } from '../logic/project';
import { SEGMENT_LABEL, SEGMENTS, type Segment, type Study } from '../logic/types';
import { accepts, computeTrimmed, computeVW, filterSegment, hasEnough, MIN_ANSWERS, steadyRange, trimOutliers, type VWResult } from '../logic/vanWestendorp';
import { vwSummary } from '../logic/vwSummary';
import { seedStudies } from '../data/seed';
import { useStore } from '../store/useStore';

const PAGE = 10;
const pc = (v: number) => `${Math.round(v * 100)}%`;
const hasRange = (r: VWResult) => r.pmc !== null && r.pme !== null && r.opp !== null;
const recommends = (r: VWResult) => hasEnough(r) && hasRange(r);

const h2 = 'font-display text-[22px] leading-tight';
const panel = 'rounded-[10px] border border-line bg-surface p-5 md:p-6';

function Factor({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="grid gap-1 border-t border-line py-4 md:grid-cols-[220px_minmax(0,1fr)] md:gap-6">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <div className="text-[15px] leading-relaxed text-ink-2">{children}</div>
    </li>
  );
}

/** The sample result, used to show what an empty stage will look like. */
let example: Study | null = null;
export const exampleStudy = () => (example ??= seedStudies()[0]);

function EmptyRange({ study }: { study: Study | undefined }) {
  const [importing, setImporting] = useState(false);
  const live = study?.status === 'fielding';
  const ex = exampleStudy();
  return (
    <>
      <StageTeaser
        title={live ? 'No answers yet' : 'Your price range goes here'}
        body={
          <>
            <p>
              This is where you see what buyers accept and where to start. The early curves show from the first answers, and at {MIN_ANSWERS} Goldilocks recommends a price.
            </p>
          </>
        }
        action={
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" to={study ? projectHref(study.id, 'ask') : NEW_PROJECT}>
              {live ? 'Send the survey' : 'Finish the survey'}
            </Button>
            {study && (
              <Button size="lg" icon={<FileUp size={16} />} onClick={() => setImporting(true)}>
                Import answers (CSV)
              </Button>
            )}
          </div>
        }
        exampleTo={projectHref(ex.id, 'range')}
      >
        <p className="mb-4 font-display text-[24px] leading-tight">
          Buyers accept {money(rangeOf(ex).pmc, ex.currency)} to {money(rangeOf(ex).pme, ex.currency)} a month. Start at {money(rangeOf(ex).opp, ex.currency)}.
        </p>
        <AcceptanceChart r={rangeOf(ex)} currency={ex.currency} height={260} />
      </StageTeaser>
      {study && <ImportCsvModal study={study} open={importing} onClose={() => setImporting(false)} />}
    </>
  );
}

export function RangePage() {
  const study = useProject();
  if (!study || study.responses.length === 0) return <EmptyRange study={study} />;
  return <Range key={study.id} study={study} />;
}

function Range({ study }: { study: Study }) {
  const trimDefault = useStore((s) => s.settings.defaults.trimOutliers);
  const toast = useStore((s) => s.toast);
  const [params] = useSearchParams();
  const [segment, setSegment] = useState<Segment | 'all'>('all');
  const [trim, setTrim] = useState(trimDefault);
  const [page, setPage] = useState(0);
  const [importOpen, setImportOpen] = useState(false);
  const [methodChoice, setMethod] = useState<boolean | null>(params.has('method') || null);

  const { responses } = study;
  const analysis = useMemo(() => {
    const seg = filterSegment(responses, segment);
    const { kept, removed } = trimOutliers(seg);
    const bySegment: Partial<Record<Segment, VWResult>> = {};
    for (const s of SEGMENTS) {
      const sr = filterSegment(responses, s);
      bySegment[s] = trim ? computeTrimmed(sr) : computeVW(sr);
    }
    const without = computeVW(kept, undefined, seg.length);
    const withAll = removed.length ? computeVW(seg) : without;
    return { r: trim ? without : withAll, other: trim ? withAll : without, removed, bySegment };
  }, [responses, segment, trim]);

  const { r, other, removed, bySegment } = analysis;
  const c = study.currency;
  const per = study.billing === 'monthly' ? 'a month' : 'a year';
  const ok = recommends(r);
  // Before there is a price to show, the early curves are the page. Afterwards they are one click away.
  const method = methodChoice ?? !ok;
  const steady = ok ? steadyRange(r) : null;
  const who = segment === 'all' ? 'Buyers' : `${SEGMENT_LABEL[segment]} buyers`;
  const answersWord = study.sample ? 'simulated answers' : r.received === 1 ? 'answer' : 'answers';
  const range = (v: VWResult) => `${money(v.pmc, c)} to ${money(v.pme, c)}`;

  const cut = filterSegment(responses, segment);
  const rows = [...cut].reverse();
  const removedIds = new Set(removed.map((x) => x.id));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const tablePoints = hasRange(r)
    ? niceTicks(r.domain[0], r.domain[1], 12).map((price) => r.at(price))
    : [];

  const pick = (s: Segment | 'all') => {
    setSegment(s);
    setPage(0);
  };
  const exportCsv = () => {
    downloadText(`${study.sample ? 'sample-' : ''}${slugify(study.name)}-${segment}-answers.csv`, responsesToCsv(cut, knownFeatures(study)));
    toast(`Exported ${num(cut.length)} ${study.sample ? 'simulated answers' : 'answers'}`);
  };

  const usable = SEGMENTS.filter((s) => recommends(bySegment[s]!));
  const thin = SEGMENTS.filter((s) => !recommends(bySegment[s]!) && bySegment[s]!.received > 0);

  return (
    <div>
      <section className="mb-9" aria-live="polite">
        {ok ? (
          <>
            <h1 className="max-w-[24ch] font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]">
              {who} accept {range(r)} {per}. Start at {money(r.opp, c)}.
            </h1>
            <p className="mt-3 text-[16px] text-muted">
              Based on {num(r.received)} answers{r.received > r.n ? `, ${num(r.received - r.n)} of them left out as extreme` : ''}.{study.sample ? ' Sample data.' : ''}
              {study.status === 'fielding' && ` Still collecting: ${num(responses.length)} of ${num(study.targetResponses)}, so this can move.`}
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]">Not enough answers yet</h1>
            <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-muted">
              {hasEnough(r)
                ? `There are ${num(r.received)} answers, but they do not form a clear range. Check that the prices were entered in the right order.`
                : `${segment === 'all' ? 'You have' : `${SEGMENT_LABEL[segment]} has`} ${num(r.received)} ${answersWord}. Goldilocks waits for ${MIN_ANSWERS} before it recommends a price, because a handful of people can move the result a lot.`}
            </p>
          </>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {ok ? (
            <>
              <Button variant="primary" size="lg" iconRight={<ArrowRight size={16} />} to={projectHref(study.id, 'recommendation')}>
                See the recommendation
              </Button>
              {study.sample && (
                <Button size="lg" to={NEW_PROJECT}>
                  Start my own project
                </Button>
              )}
            </>
          ) : segment !== 'all' ? (
            <Button variant="primary" size="lg" onClick={() => pick('all')}>
              Show all buyers
            </Button>
          ) : study.status === 'fielding' ? (
            <Button variant="primary" size="lg" to={projectHref(study.id, 'ask')}>
              Get more answers
            </Button>
          ) : (
            <Button variant="primary" size="lg" icon={<FileUp size={16} />} onClick={() => setImportOpen(true)}>
              Import more answers
            </Button>
          )}
        </div>
      </section>

      <div role="group" aria-label="Show answers from" className="mb-4 flex flex-wrap gap-2">
        {(['all', ...SEGMENTS] as const).map((s) => (
          <button
            key={s}
            aria-pressed={segment === s}
            onClick={() => pick(s)}
            className={clsx(
              'min-h-10 rounded-[10px] border px-3.5 text-[14px] font-medium transition-colors',
              segment === s ? 'border-ink bg-ink text-white' : 'border-line-strong bg-surface text-ink hover:border-ink',
            )}
          >
            {s === 'all' ? 'All buyers' : SEGMENT_LABEL[s]} <span className={clsx('tabular', segment === s ? 'text-white/80' : 'text-muted')}>{num(filterSegment(responses, s).length)}</span>
          </button>
        ))}
      </div>

      {ok && (
        <section className={panel} aria-label="Who would accept each price">
          <h2 className={h2}>How many buyers accept each price</h2>
          <p className="mt-1 mb-3 max-w-[68ch] text-[14.5px] leading-relaxed text-muted">
            Below {money(r.pmc, c)}, too many buyers doubt the quality. Above {money(r.pme, c)}, too many walk away. At {money(r.opp, c)}, about as many say too cheap as too expensive.
            {steady && ` From ${money(steady[0], c)} to ${money(steady[1], c)} the share who accept hardly changes, so you can pick a rounder price in there.`}
          </p>
          <AcceptanceChart r={r} currency={c} />
        </section>
      )}

      {ok && (
        <section className="mt-10">
          <h2 className={h2}>What would change this?</h2>
          <ul className="mt-4 border-b border-line">
            <Factor title="Who you ask">
              {segment !== 'all' ? (
                <>
                  You are looking at {SEGMENT_LABEL[segment]} buyers only.{' '}
                  <button className="font-semibold text-pine underline underline-offset-4" onClick={() => pick('all')}>
                    Show all buyers
                  </button>
                </>
              ) : (
                <>
                  {usable.length > 0 && (
                    <ul className="space-y-1.5">
                      {usable.map((s) => (
                        <li key={s}>
                          <button className="font-semibold text-pine underline underline-offset-4" onClick={() => pick(s)}>
                            {SEGMENT_LABEL[s]}
                          </button>{' '}
                          accepts {range(bySegment[s]!)}. Start at {money(bySegment[s]!.opp, c)}.
                        </li>
                      ))}
                    </ul>
                  )}
                  {thin.length > 0 && (
                    <p className={usable.length ? 'mt-1.5' : ''}>
                      Too few answers for a separate price: {thin.map((s) => `${SEGMENT_LABEL[s]} (${num(bySegment[s]!.received)} of ${MIN_ANSWERS})`).join(', ')}.
                    </p>
                  )}
                </>
              )}
            </Factor>
            <Factor title="Extreme answers">
              {removed.length === 0
                ? 'There are none here. Nobody’s prices sit far from everyone else’s.'
                : trim
                  ? `We ignored ${num(removed.length)} that sat far from everyone else’s. With ${removed.length === 1 ? 'it' : 'them'}, the range is ${range(other)} and the start price ${money(other.opp, c)}.`
                  : `${num(removed.length)} ${removed.length === 1 ? 'answer sits' : 'answers sit'} far from everyone else’s. Without ${removed.length === 1 ? 'it' : 'them'}, the range is ${range(other)} and the start price ${money(other.opp, c)}.`}
            </Factor>
            <Factor title="Asking is not selling">
              People told you what they think of a price. They have not paid it. Test {money(r.opp, c)} with real buyers before you roll it out.{' '}
              <Link to={projectHref(study.id, 'recommendation')} className="font-semibold text-pine underline underline-offset-4">
                See the test plan
              </Link>
            </Factor>
          </ul>
        </section>
      )}

      {ok && (
        <p className="mt-6 text-[15px] leading-relaxed text-ink-2">
          <span className="font-semibold text-ink">Changing plans too?</span> Compare what each plan costs and includes before you decide.{' '}
          <Link to={projectHref(study.id, 'packages')} className="font-semibold text-pine underline underline-offset-4">
            Try your plans
          </Link>
        </p>
      )}

      {responses.length > 0 && (
        <section className="mt-8">
          <button
            aria-expanded={method}
            aria-controls="method-panel"
            onClick={() => setMethod(!method)}
            className="flex min-h-12 w-full items-center justify-between gap-4 rounded-[10px] border border-line-strong bg-surface px-5 text-left text-[16px] font-semibold hover:border-ink"
          >
            {method ? 'Hide the method' : 'Show the method'}
            <ChevronDown size={18} className={clsx('shrink-0 transition-transform duration-200', method && 'rotate-180')} aria-hidden />
          </button>

          {method && (
            <div id="method-panel" className="mt-5 space-y-6">
              <div className={panel}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className={h2}>The four curves</h2>
                    <p className="mt-1 max-w-[68ch] text-[14.5px] leading-relaxed text-muted">
                      Each buyer named four prices: too cheap, cheap, expensive and too expensive. The curves add those up. Where they cross gives the range and the start price. This is
                      the Van Westendorp method.{' '}
                      <Link to="/help" className="font-semibold text-pine underline underline-offset-4">
                        How it works
                      </Link>
                    </p>
                  </div>
                  <label className="flex min-h-10 items-center gap-2.5 text-[14px] font-medium">
                    <Switch
                      checked={trim}
                      onChange={setTrim}
                      label="Ignore extreme answers"
                    />
                    Ignore extreme answers <span className="font-normal text-muted">({num(removed.length)})</span>
                  </label>
                </div>
                {hasRange(r) ? (
                  <>
                    {!ok && <p className="mt-4 text-[14.5px] font-semibold">Early curves from {num(r.received)} {answersWord}. They will move, so do not set a price from them.</p>}
                    <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
                      <VWChart r={r} currency={c} height={380} />
                      <ol className="space-y-4 text-[14px]">
                        {(
                          [
                            ['Bottom of the accepted range', 'PMC', r.pmc, 'Below this, more people call it too cheap than say it is not cheap.'],
                            ['Start price', 'OPP', r.opp, 'As many call it too cheap as too expensive.'],
                            ['Seen as normal', 'IPP', r.ipp, 'As many call it cheap as expensive.'],
                            ['Top of the accepted range', 'PME', r.pme, 'Above this, more people call it too expensive than say it is not expensive.'],
                          ] as const
                        ).map(([name, code, v, what], i) => (
                          <li key={code} className="grid grid-cols-[24px_1fr] gap-3">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[12.5px] font-semibold text-white">{i + 1}</span>
                            <div>
                              <div className="flex items-baseline justify-between gap-3">
                                <span className="font-semibold">
                                  {name} <span className="font-normal text-muted">({code})</span>
                                </span>
                                <span className="text-[16px] font-semibold tabular">{money(v, c)}</span>
                              </div>
                              <p className="mt-0.5 leading-snug text-muted">{what}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                    {ok && (
                      <p className="mt-6 max-w-[80ch] border-t border-line pt-5 text-[14.5px] leading-relaxed text-ink-2">
                        {vwSummary({ r, currency: c, segment, trimmed: trim ? removed.length : 0, product: study.product, bySegment, currentPrice: study.rec?.currentPrice })}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-5 text-[14.5px]">The curves do not cross yet. They need more answers.</p>
                )}
              </div>

              {tablePoints.length > 0 && (
                <div className={panel}>
                  <h2 className={h2}>The same curves as numbers</h2>
                  <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Share of buyers at each price">
                    <table className="w-full min-w-[460px] text-[14px] tabular">
                      <thead>
                        <tr className="text-left text-[13px] text-muted">
                          <th scope="col" className="py-2 pr-4 font-medium">Price</th>
                          <th scope="col" className="py-2 pr-4 text-right font-medium">Too cheap</th>
                          <th scope="col" className="py-2 pr-4 text-right font-medium">Would accept</th>
                          <th scope="col" className="py-2 text-right font-medium">Too expensive</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tablePoints.map((p) => (
                          <tr key={p.price} className="border-t border-line">
                            <th scope="row" className="py-2 pr-4 text-left font-semibold">{money(p.price, c)}</th>
                            <td className="py-2 pr-4 text-right">{pc(p.tooCheap)}</td>
                            <td className="py-2 pr-4 text-right">{pc(accepts(p))}</td>
                            <td className="py-2 text-right">{pc(p.tooExpensive)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className={panel}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className={h2}>Every answer</h2>
                    <p className="mt-1 text-[14px] text-muted">
                      {num(rows.length)} {study.sample ? 'simulated ' : ''}
                      {rows.length === 1 ? 'answer' : 'answers'}
                      {trim && removed.length ? '. The ones we ignored are marked.' : '.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-[13.5px] text-muted tabular">
                    <Button size="sm" className="mr-2" icon={<Download size={14} />} onClick={exportCsv} disabled={!cut.length}>
                      Export CSV
                    </Button>
                    Page {page + 1} of {pages}
                    <IconButton label="Previous page" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                      <ChevronLeft size={16} />
                    </IconButton>
                    <IconButton label="Next page" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}>
                      <ChevronRight size={16} />
                    </IconButton>
                  </div>
                </div>
                <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Every answer">
                  <table className="w-full min-w-[640px] text-[14px] tabular">
                    <thead>
                      <tr className="text-left text-[13px] text-muted">
                        <th scope="col" className="py-2 pr-4 font-medium">Buyer</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Too cheap</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Cheap</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Expensive</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Too expensive</th>
                        <th scope="col" className="py-2 text-right font-medium">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(page * PAGE, page * PAGE + PAGE).map((x, i) => {
                        const out = trim && removedIds.has(x.id);
                        return (
                          <tr key={x.id} className={clsx('border-t border-line', out && 'text-muted')}>
                            <td className="py-2 pr-4">
                              <span className="text-muted">{rows.length - page * PAGE - i}</span> {SEGMENT_LABEL[x.segment]}
                              {out && <span className="ml-2 rounded-[6px] bg-sunken px-1.5 py-0.5 text-[12px]">ignored</span>}
                            </td>
                            <td className="py-2 pr-4 text-right">{typedPrice(x.tooCheap, c)}</td>
                            <td className="py-2 pr-4 text-right">{typedPrice(x.cheap, c)}</td>
                            <td className="py-2 pr-4 text-right">{typedPrice(x.expensive, c)}</td>
                            <td className="py-2 pr-4 text-right">{typedPrice(x.tooExpensive, c)}</td>
                            <td className="py-2 text-right text-muted">{relativeTime(x.submittedAt)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
      <ImportCsvModal study={study} open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
