import { ArrowRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BillingToggle } from '../components/marketing/BillingToggle';
import { PlanGrid } from '../components/marketing/PlanGrid';
import { GiltLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { TRIAL_DAYS, type Billing } from '../data/pricing';
import { HammerFigure, useSampleVW, type HammerReading } from '../components/marketing/HammerFigure';
import { defaultQuestions, seedScenarios, seedStudies } from '../data/seed';
import { money } from '../logic/format';
import { memoFacts } from '../logic/memo';

function useTitle(t: string) {
  useEffect(() => {
    document.title = t;
  }, [t]);
}

function useHashScroll() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [hash]);
}

function ConditionReport({ r, pmc, pme }: { r: HammerReading | null; pmc: number; pme: number }) {
  const verdict = !r
    ? ''
    : r.zone === 'below'
      ? 'Below the estimate. Buyers start to doubt the quality.'
      : r.zone === 'above'
        ? 'Above the estimate. Too many buyers walk away.'
        : r.nearOptimal
          ? 'Within the estimate, at the optimal price point.'
          : 'Within the estimate.';
  return (
    <div className="flex h-full flex-col border-t border-ink pt-3 lg:border-t-0 lg:border-l lg:border-line lg:pt-0 lg:pl-6">
      <div className="font-serif text-[13px] text-muted italic">Condition report</div>
      <dl className="mt-3 space-y-3 text-[14px]">
        <div>
          <dt className="text-[12.5px] text-muted">Lot</dt>
          <dd className="font-semibold text-ink">Tidepool Pro, per seat, monthly</dd>
        </div>
        <div>
          <dt className="text-[12.5px] text-muted">Estimate</dt>
          <dd className="font-serif text-[26px] leading-tight text-brand-900 tabular">
            <span className="estimate-rule">
              {money(pmc)}–{money(pme).replace('$', '')}
            </span>
          </dd>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div>
            <dt className="text-[12.5px] text-muted">Too cheap at {r ? money(r.price) : ''}</dt>
            <dd className="font-serif text-[22px] text-ink tabular">{r ? Math.round(r.tooCheap * 100) : 0}%</dd>
          </div>
          <div>
            <dt className="text-[12.5px] text-muted">Too expensive</dt>
            <dd className="font-serif text-[22px] text-ink tabular">{r ? Math.round(r.tooExpensive * 100) : 0}%</dd>
          </div>
        </div>
      </dl>
      <p aria-live="polite" className="mt-4 min-h-[3em] font-serif text-[16px] leading-snug text-brand-800 italic">
        {verdict}
      </p>
      <p className="mt-auto pt-3 text-[12px] text-faint">Drag the hammer, or focus the chart and use the arrow keys. Sample data.</p>
    </div>
  );
}

function SurveySlip() {
  const q = defaultQuestions();
  const rows: [string, string, number][] = [
    ['Too cheap', q.tooCheap, 30],
    ['A bargain', q.cheap, 55],
    ['Getting expensive', q.expensive, 95],
    ['Too expensive', q.tooExpensive, 140],
  ];
  return (
    <div className="rounded-[4px] border border-line bg-surface p-5 shadow-card">
      <div className="flex items-baseline justify-between border-b border-line pb-3">
        <span className="font-serif text-[15px] text-ink">Four questions, one respondent</span>
        <span className="text-[12px] text-faint">about 90 seconds</span>
      </div>
      <ol className="mt-3 space-y-3">
        {rows.map(([k, text, v]) => (
          <li key={k} className="grid grid-cols-[1fr_auto] items-center gap-4">
            <div>
              <div className="text-[12px] font-semibold text-gilt-deep">{k}</div>
              <div className="text-[13.5px] leading-snug text-ink-2">{text.replace('{product}', 'Tidepool Pro')}</div>
            </div>
            <div className="rounded-[3px] border border-line-strong px-2.5 py-1 font-serif text-[15px] text-ink tabular">${v}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const COMPARE: [string, string, string][] = [
  ['Where the price comes from', 'Competitor pages and a gut call', 'What your buyers say is too cheap and too expensive'],
  ['Seeing the trade-off', 'A tab of guesses nobody updates', 'Revenue and conversion move as you change a tier'],
  ['Getting sign-off', 'A slide that invites a debate', 'A memo where every sentence cites a number'],
  ['After launch', 'Hope', 'A price test sized to your trial volume'],
];

export function LandingPage() {
  useTitle("Goldilocks | Find the price that's just right");
  useHashScroll();
  const vw = useSampleVW();
  const [reading, setReading] = useState<HammerReading | null>(null);
  const [billing, setBilling] = useState<Billing>('monthly');
  const pmc = Math.round(vw.pmc ?? 0);
  const pme = Math.round(vw.pme ?? 0);

  const facts = useMemo(() => {
    const studies = seedStudies();
    const scenarios = seedScenarios();
    const f = memoFacts({ scenario: scenarios[1], baseline: scenarios[0], study: studies[0] });
    return { f, scenario: scenarios[1], baseline: scenarios[0] };
  }, []);
  const mrrChange = (facts.f.result.mrr - facts.f.baseResult.mrr) / facts.f.baseResult.mrr;
  const convChange = (facts.f.result.conversion - facts.f.baseResult.conversion) * 100;

  return (
    <div className="min-h-screen bg-surface text-ink">
      <SiteHeader />

      {/* First viewport: the catalogue plate */}
      <section className="mx-auto max-w-[1280px] px-5 pt-12 pb-16 md:px-10 md:pt-14">
        <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <h1 className="rise font-display text-[clamp(46px,6.6vw,92px)] leading-[0.98] tracking-[-0.02em] text-brand-900 [text-wrap:balance]">
            Find the price that’s <span className="estimate-rule">just right.</span>
          </h1>
          <div className="rise [animation-delay:80ms]">
            <p className="max-w-[44ch] text-[17px] leading-relaxed text-ink-2">
              Goldilocks runs your price-sensitivity study, tests your packaging against a market of 2,000 prospects, and writes the memo you
              take into the pricing meeting.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <GiltLink to="/start?plan=team" size="lg">
                Start free trial <ArrowRight size={16} />
              </GiltLink>
              <Link
                to="/tour"
                className="press inline-flex h-12 items-center rounded-[3px] border border-brand-800 px-5 text-[15px] font-semibold text-brand-900 hover:bg-brand-50"
              >
                Take the 2-minute tour
              </Link>
            </div>
            <p className="mt-3 text-[13.5px] text-muted">
              {TRIAL_DAYS} days of Team, free. No card. Or{' '}
              <Link to="/studies/pro-q3/analysis" className="font-semibold text-brand-800 underline underline-offset-2">
                open the sample study
              </Link>{' '}
              without signing up.
            </p>
          </div>
        </div>

        <div className="rise mt-12 grid gap-6 border-t-2 border-brand-900 pt-6 [animation-delay:160ms] lg:grid-cols-[88px_minmax(0,1fr)_280px]">
          <div className="flex items-baseline gap-3 lg:block">
            <div className="font-serif text-[13px] text-muted italic">Lot</div>
            <div className="font-display text-[72px] leading-[0.9] text-gilt lg:text-[104px]">1</div>
          </div>
          <div>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-serif text-[18px] text-ink">How much would you pay for Tidepool Pro?</span>
              <span className="text-[12.5px] text-muted">211 respondents · 1 outlier trimmed</span>
            </div>
            <HammerFigure onReading={setReading} />
          </div>
          <ConditionReport r={reading} pmc={pmc} pme={pme} />
        </div>
      </section>

      {/* What you get, stated plainly */}
      <section aria-label="What is in the box" className="border-y border-line bg-surface">
        <dl className="mx-auto grid max-w-[1280px] grid-cols-2 px-5 md:px-10 lg:grid-cols-4">
          {[
            ['4 questions', 'per respondent, about 90 seconds'],
            ['2,000 prospects', 'in the sample market that re-decides on every change'],
            ['1 memo', 'with rationale, risks and a sized price test'],
            ['Since 1976', 'Van Westendorp, the method pricing teams already trust'],
          ].map(([k, v], i) => (
            <div key={k} className={'py-6 ' + (i % 2 === 1 ? 'border-l border-line pl-5 ' : 'pr-5 ') + (i === 2 ? 'border-t border-line lg:border-t-0 lg:border-l lg:pl-5 ' : '') + (i === 3 ? 'border-t lg:border-t-0 ' : '')}>
              <dt className="font-display text-[28px] leading-none text-brand-900">{k}</dt>
              <dd className="mt-2 text-[13.5px] leading-snug text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* The status quo */}
      <section className="mx-auto max-w-[1280px] px-5 py-20 md:px-10 md:py-28">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="max-w-[16ch] font-display text-[clamp(32px,3.8vw,50px)] leading-[1.03] text-brand-900 [text-wrap:balance]">
              You know how the pricing meeting goes.
            </h2>
            <p className="mt-5 max-w-[42ch] text-[16px] leading-relaxed text-ink-2">
              Someone shares three competitor pricing pages. Someone else says customers would pay double. The CEO picks a round number. Nobody can
              say what it will do to conversion, and six months later nobody remembers why.
            </p>
          </div>
          <ul className="divide-y divide-line border-y-2 border-brand-900 md:hidden">
            {COMPARE.map(([k, a, b]) => (
              <li key={k} className="py-4">
                <div className="text-[14px] font-semibold text-ink">{k}</div>
                <div className="mt-1.5 text-[14px] text-muted line-through decoration-line-strong">{a}</div>
                <div className="mt-1 text-[15px] text-brand-900">{b}</div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <table className="w-full border-t-2 border-brand-900 text-left text-[14.5px]">
              <thead>
                <tr className="text-[12.5px] text-muted">
                  <td className="w-[30%]" />
                  <th className="py-3 pr-4 font-serif text-[15px] font-normal italic">The spreadsheet way</th>
                  <th className="py-3 font-serif text-[15px] font-normal text-brand-900 italic">With Goldilocks</th>
                </tr>
              </thead>
              <tbody className="align-top">
                {COMPARE.map(([k, a, b]) => (
                  <tr key={k} className="border-t border-line">
                    <th scope="row" className="py-4 pr-4 font-semibold text-ink">{k}</th>
                    <td className="py-4 pr-4 text-muted">{a}</td>
                    <td className="py-4 text-ink">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* The method */}
      <section id="method" className="scroll-mt-6 border-t border-line bg-canvas">
        <div className="mx-auto max-w-[1280px] px-5 py-20 md:px-10 md:py-28">
          <h2 className="max-w-[18ch] font-display text-[clamp(34px,4.2vw,56px)] leading-[1.02] text-brand-900 [text-wrap:balance]">
            From a pricing question to a signed-off price.
          </h2>
          <p className="mt-4 max-w-[60ch] text-[16.5px] leading-relaxed text-muted">
            Three steps, each one feeding the next. The sample workspace has all three finished, so you can read the whole sale before you run your own.
          </p>

          <div className="mt-14 divide-y divide-line-strong border-y border-line-strong">
            <article className="grid gap-8 py-12 lg:grid-cols-[88px_minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="font-display text-[56px] leading-none text-gilt-deep">I</div>
              <div>
                <h3 className="font-display text-[30px] leading-tight text-ink">The study</h3>
                <p className="mt-3 max-w-[46ch] text-[15.5px] leading-relaxed text-ink-2">
                  Ask your market four Van Westendorp questions. Send a survey link and watch responses arrive, or import results from any tool as
                  CSV. Goldilocks draws the four curves and finds the range of prices buyers accept.
                </p>
                <dl className="mt-6 grid max-w-[46ch] grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 text-[14px]">
                  <dt className="text-muted">Respondents</dt>
                  <dd className="text-ink">50 to 500, split by segment</dd>
                  <dt className="text-muted">You get</dt>
                  <dd className="text-ink">Acceptable range, optimal price, per-segment table</dd>
                </dl>
              </div>
              <SurveySlip />
            </article>

            <article className="grid gap-8 py-12 lg:grid-cols-[88px_minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="font-display text-[56px] leading-none text-gilt-deep">II</div>
              <div>
                <h3 className="font-display text-[30px] leading-tight text-ink">The packaging lab</h3>
                <p className="mt-3 max-w-[46ch] text-[15.5px] leading-relaxed text-ink-2">
                  Change a tier’s price, seat limit or features. A sample market of 2,000 prospects re-decides what to buy on every change, so you
                  see revenue, conversion and cannibalization move before anything ships.
                </p>
                <dl className="mt-6 grid max-w-[46ch] grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 text-[14px]">
                  <dt className="text-muted">Compare</dt>
                  <dd className="text-ink">Up to three scenarios against today’s pricing</dd>
                  <dt className="text-muted">Starts from</dt>
                  <dd className="text-ink">Your study’s acceptable range</dd>
                </dl>
              </div>
              <div className="rounded-[4px] border border-line bg-surface shadow-card">
                <div className="flex items-baseline justify-between border-b border-line px-5 py-3">
                  <span className="font-serif text-[15px] text-ink">{facts.scenario.name}</span>
                  <span className="text-[12px] text-faint">vs {facts.baseline.name.toLowerCase()}</span>
                </div>
                <table className="w-full text-[14px]">
                  <thead>
                    <tr className="text-left text-[12px] text-muted">
                      <th className="px-5 pt-3 pb-1 font-medium">Tier</th>
                      <th className="px-5 pt-3 pb-1 text-right font-medium">Today</th>
                      <th className="px-5 pt-3 pb-1 text-right font-medium">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.scenario.tiers.map((t, i) => {
                      const b = facts.baseline.tiers[i];
                      const changed = b && b.price !== t.price;
                      return (
                        <tr key={t.id} className="border-t border-line">
                          <td className="px-5 py-2.5 font-medium">{t.name}</td>
                          <td className="px-5 py-2.5 text-right text-muted tabular">{b ? money(b.price) : '—'}</td>
                          <td className="px-5 py-2.5 text-right tabular">
                            <span className={changed ? 'rounded-[2px] bg-gilt-wash px-1.5 py-0.5 font-semibold text-gilt-deep' : ''}>{money(t.price)}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="grid grid-cols-2 border-t border-line">
                  <div className="px-5 py-4">
                    <div className="text-[12px] text-muted">New MRR</div>
                    <div className="font-serif text-[24px] text-ink tabular">
                      {mrrChange >= 0 ? '+' : ''}
                      {(mrrChange * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="border-l border-line px-5 py-4">
                    <div className="text-[12px] text-muted">Trial-to-paid</div>
                    <div className="font-serif text-[24px] text-ink tabular">
                      {convChange >= 0 ? '+' : ''}
                      {convChange.toFixed(1)} pts
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <article className="grid gap-8 py-12 lg:grid-cols-[88px_minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="font-display text-[56px] leading-none text-gilt-deep">III</div>
              <div>
                <h3 className="font-display text-[30px] leading-tight text-ink">The memo</h3>
                <p className="mt-3 max-w-[46ch] text-[15.5px] leading-relaxed text-ink-2">
                  Pick a scenario and Goldilocks writes the recommendation: rationale, risks, an A/B price test with its sample size, grandfathering,
                  rollout and a comms checklist. Edit it, share a link or print it.
                </p>
                <dl className="mt-6 grid max-w-[46ch] grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 text-[14px]">
                  <dt className="text-muted">Written from</dt>
                  <dd className="text-ink">Computed numbers only</dd>
                  <dt className="text-muted">Export</dt>
                  <dd className="text-ink">Markdown, PDF, share link</dd>
                </dl>
              </div>
              <div className="relative rounded-[4px] border border-line bg-surface p-7 shadow-pop">
                <div className="font-serif text-[12.5px] text-muted italic">Recommendation memo · sample</div>
                <h4 className="mt-2 font-display text-[26px] leading-tight text-brand-900">{facts.scenario.name}</h4>
                <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">
                  Move <strong className="font-semibold text-ink">{facts.f.focusTier.name}</strong> from {money(facts.f.focusBaseTier.price)} to{' '}
                  <strong className="font-semibold text-ink">{money(facts.f.focusTier.price)}</strong>, inside the acceptable range of {money(pmc)}–
                  {money(pme).replace('$', '')}. Modeled new MRR changes by {mrrChange >= 0 ? '+' : ''}
                  {(mrrChange * 100).toFixed(1)}%.
                </p>
                <div className="mt-5 border-t border-line pt-4">
                  <div className="text-[12.5px] font-semibold text-gilt-deep">Price test</div>
                  <p className="mt-1 text-[14px] leading-relaxed text-ink-2">
                    {facts.f.perArm.toLocaleString()} trials per arm, about {facts.f.weeks} weeks at current volume.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Provenance */}
      <section className="bg-brand-900 text-white">
        <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="font-display text-[clamp(34px,4.2vw,56px)] leading-[1.02] [text-wrap:balance]">Every number has a provenance.</h2>
            <p className="mt-5 max-w-[40ch] font-serif text-[17px] leading-relaxed text-brand-200 italic">
              Pricing gets decided with a spreadsheet and a gut call. Goldilocks shows its working, so you can defend the number when someone asks
              where it came from.
            </p>
          </div>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {[
              ['Curves you can check', 'Four cumulative curves on a 240-point price grid. Intersections found by interpolation, not eyeballed.'],
              ['Outliers in the open', 'Respondents outside Tukey’s fences are trimmed, counted and shown. Switch it off with one toggle.'],
              ['A market that answers back', '2,000 seeded prospects across three segments re-decide on every change you make in the lab.'],
              ['Tests sized properly', 'Price-test sample sizes come from a two-proportion test, with the weeks it will take at your volume.'],
              ['Words from numbers', 'Every sentence in a memo is filled from a computed figure. Nothing is made up to sound confident.'],
              ['Your data, your tools', 'Bring results from any survey tool as CSV. Bad rows are flagged with a reason, never silently dropped.'],
            ].map(([t, b]) => (
              <li key={t} className="border-t border-white/15 pt-4">
                <div className="flex items-center gap-2 text-[15px] font-semibold text-gilt-bright">
                  <Plus size={14} strokeWidth={2.5} aria-hidden />
                  {t}
                </div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-brand-100">{b}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing preview */}
      <section className="mx-auto max-w-[1280px] px-5 py-20 md:px-10 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="max-w-[20ch] font-display text-[clamp(32px,3.8vw,50px)] leading-[1.03] text-brand-900 [text-wrap:balance]">
              Start free. Pay when you field your own study.
            </h2>
            <p className="mt-4 max-w-[52ch] text-[16px] leading-relaxed text-ink-2">
              Every plan has the study, the lab and the memo. Paid plans add seats, studies and responses, with a {TRIAL_DAYS}-day trial and no card to
              start.
            </p>
          </div>
          <BillingToggle value={billing} onChange={setBilling} />
        </div>
        <div className="mt-10">
          <PlanGrid billing={billing} />
        </div>
        <p className="mt-6 text-[14px] text-muted">
          Questions about seats, billing or cancelling?{' '}
          <Link to="/pricing" className="font-semibold text-brand-800 underline underline-offset-2">
            See the full pricing page
          </Link>
          .
        </p>
      </section>

      {/* Fit + questions */}
      <section className="mx-auto grid max-w-[1280px] gap-14 border-t border-line px-5 py-20 md:px-10 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          <h2 className="font-display text-[clamp(30px,3.4vw,44px)] leading-[1.05] text-brand-900">Made for the person who owns the price.</h2>
          <p className="mt-4 max-w-[44ch] text-[16px] leading-relaxed text-ink-2">
            Product marketers, product leaders and founders setting a price for the first time, or changing one before a packaging refresh.
          </p>
          <ul className="mt-6 space-y-2.5 text-[15px] text-ink-2">
            {['Launching a new plan or add-on', 'Moving features between tiers', 'Raising prices without losing deals', 'Defending a number to your CEO'].map((x) => (
              <li key={x} className="flex gap-3">
                <span className="mt-[9px] h-px w-4 shrink-0 bg-gilt" aria-hidden />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {[
            [
              'What is a Van Westendorp study?',
              'A survey method that asks buyers four price questions: too cheap, a bargain, getting expensive, too expensive. Where the answers cross, you get the range of prices the market will accept and the point where the fewest people object.',
            ],
            [
              'Do I need my own respondents?',
              'For your own study, yes: send the survey link to customers, trial users or a panel, or import answers you already have. To learn the method first, the sample workspace has a finished study with 212 responses.',
            ],
            ['How long does a study take?', 'Respondents need about 90 seconds each. Most teams collect 100 to 250 responses in one to two weeks.'],
            [
              'What happens when my trial ends?',
              `Nothing is charged automatically. After ${TRIAL_DAYS} days you pick a paid plan or carry on with Free, and your studies, scenarios and memos stay where they are.`,
            ],
            ['I already ran a survey. Can I use it?', 'Yes. Import the four answers as CSV from any survey tool. Rows that can’t be read are flagged with the reason, never silently dropped.'],
            [
              'Where does my data live?',
              'In this version, everything you enter is stored in your browser. Nothing is sent to a server unless you choose to share a memo link.',
            ],
          ].map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-serif text-[19px] text-ink">
                {q}
                <Plus size={18} className="shrink-0 text-gilt-deep transition-transform duration-200 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Close */}
      <section className="border-t border-line bg-gilt-wash">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-8 px-5 py-16 md:flex-row md:items-center md:px-10">
          <h2 className="max-w-[20ch] font-display text-[clamp(32px,3.8vw,50px)] leading-[1.02] text-brand-900">Walk in with a price you can defend.</h2>
          <div>
            <div className="flex flex-wrap gap-3">
              <GiltLink to="/start?plan=team" size="lg">
                Start free trial <ArrowRight size={16} />
              </GiltLink>
              <Link to="/tour" className="press inline-flex h-12 items-center rounded-[3px] border border-brand-800 px-5 text-[15px] font-semibold text-brand-900 hover:bg-white">
                Take the tour
              </Link>
            </div>
            <p className="mt-3 text-[13.5px] text-ink-2">{TRIAL_DAYS}-day trial · no card needed · cancel anytime</p>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
