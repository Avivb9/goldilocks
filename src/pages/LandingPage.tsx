import { ArrowRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BillingToggle } from '../components/marketing/BillingToggle';
import { BowlsFigure, useSampleVW } from '../components/marketing/BowlsFigure';
import { PlanGrid } from '../components/marketing/PlanGrid';
import { GiltLink, OutlineLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { TRIAL_DAYS, type Billing } from '../data/pricing';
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

const chunky = 'rounded-[26px] border-[3px] border-ink bg-surface shadow-[0_8px_0_#1b1a33]';

function SurveySlip() {
  const q = defaultQuestions();
  const rows: [string, string, number, string][] = [
    ['Too cheap', q.tooCheap, 30, 'bg-cold-wash text-cold-deep'],
    ['A bargain', q.cheap, 55, 'bg-gilt-wash text-gilt-deep'],
    ['Getting expensive', q.expensive, 95, 'bg-gilt-wash text-gilt-deep'],
    ['Too expensive', q.tooExpensive, 140, 'bg-hot-wash text-hot-deep'],
  ];
  return (
    <div className={chunky + ' p-6'}>
      <div className="flex items-baseline justify-between border-b-2 border-line pb-3">
        <span className="font-display text-[17px] font-bold">Four questions, one buyer</span>
        <span className="text-[13px] text-muted">about 90 seconds</span>
      </div>
      <ol className="mt-4 space-y-3">
        {rows.map(([k, text, v, tone]) => (
          <li key={k} className="grid grid-cols-[1fr_auto] items-center gap-4">
            <div>
              <span className={'inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold ' + tone}>{k}</span>
              <div className="mt-1 text-[14px] leading-snug text-ink-2">{text.replace('{product}', 'Tidepool Pro')}</div>
            </div>
            <div className="rounded-full border-2 border-ink px-3 py-1 font-display text-[16px] font-bold tabular">${v}</div>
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

const FAQ: [string, string][] = [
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
    'Your workspace is saved to your account so it follows you across devices. Survey answers are stored with the study they belong to, and respondents never need an account.',
  ],
];

export function LandingPage() {
  useTitle("Goldilocks | Find the price that's just right");
  useHashScroll();
  const vw = useSampleVW();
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
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      {/* First viewport: three bowls and a spoon */}
      <section className="overflow-hidden bg-gilt-bright">
        <div className="mx-auto max-w-[1180px] px-5 pt-10 pb-20 text-center md:px-10 md:pt-14">
          <p className="rise inline-block rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold tracking-[0.06em] text-gilt-bright uppercase">
            Pricing research in an afternoon
          </p>
          <h1 className="rise mx-auto mt-5 max-w-[15ch] font-display text-[clamp(50px,8vw,112px)] leading-[0.92] font-extrabold tracking-[-0.045em] [animation-delay:60ms] [text-wrap:balance]">
            Not too cheap. Not too steep. <span className="text-hot-deep">Just right.</span>
          </h1>
          <p className="rise mx-auto mt-6 max-w-[40ch] text-[19px] leading-relaxed [animation-delay:120ms] md:text-[20px]">
            Ask real buyers four questions. Goldilocks finds the price band they’ll accept, tests your packaging, and writes the memo you take to your CEO.
          </p>
          <div className="rise mt-8 flex flex-wrap justify-center gap-3 [animation-delay:180ms]">
            <GiltLink to="/start?plan=team" size="lg">
              Taste-test your price <ArrowRight size={17} />
            </GiltLink>
            <OutlineLink to="/tour">Take the 2-minute tour</OutlineLink>
          </div>
          <p className="mt-4 text-[14px]">
            {TRIAL_DAYS} days of Team, free. No card. Or{' '}
            <Link to="/studies/pro-q3/analysis" className="font-semibold underline underline-offset-2">
              open the sample study
            </Link>{' '}
            without signing up.
          </p>

          <div className="rise mx-auto mt-14 max-w-[960px] [animation-delay:240ms]">
            <BowlsFigure />
          </div>
        </div>
      </section>

      {/* What you get */}
      <section aria-label="What is in the bowl" className="mx-auto max-w-[1180px] px-5 pt-16 md:px-10">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['4 questions', 'per respondent, about 90 seconds'],
            ['2,000 prospects', 'in a sample market that re-decides on every change'],
            ['1 memo', 'with rationale, risks and a sized price test'],
            ['Since 1976', 'Van Westendorp, the method pricing teams already trust'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-[22px] bg-surface p-5 ring-2 ring-line">
              <dt className="font-display text-[30px] leading-none font-extrabold tracking-[-0.03em]">{k}</dt>
              <dd className="mt-2 text-[14.5px] leading-snug text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* The status quo */}
      <section className="mx-auto max-w-[1180px] px-5 py-20 md:px-10 md:py-24">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)] lg:items-start">
          <div>
            <h2 className="max-w-[14ch] font-display text-[clamp(34px,4.2vw,54px)] leading-[1] font-extrabold tracking-[-0.035em] [text-wrap:balance]">
              You know how the pricing meeting goes.
            </h2>
            <p className="mt-5 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">
              Someone shares three competitor pricing pages. Someone else says customers would pay double. The CEO picks a round number. Nobody can say what it will do to
              conversion, and six months later nobody remembers why.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[26px] bg-cold-wash p-6">
              <p className="font-display text-[20px] font-extrabold text-cold-deep">The spreadsheet way</p>
              <ul className="mt-4 space-y-4">
                {COMPARE.map(([k, a]) => (
                  <li key={k}>
                    <div className="text-[13px] font-semibold text-muted">{k}</div>
                    <div className="mt-0.5 text-[16px] text-ink-2">{a}</div>
                  </li>
                ))}
              </ul>
            </div>
            <div className={chunky + ' bg-gilt-wash p-6'}>
              <p className="font-display text-[20px] font-extrabold">With Goldilocks</p>
              <ul className="mt-4 space-y-4">
                {COMPARE.map(([k, , b]) => (
                  <li key={k}>
                    <div className="text-[13px] font-semibold text-gilt-deep">{k}</div>
                    <div className="mt-0.5 text-[16px] font-medium">{b}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* The method */}
      <section id="method" className="scroll-mt-6 border-t-[3px] border-ink bg-surface">
        <div className="mx-auto max-w-[1180px] px-5 py-20 md:px-10 md:py-24">
          <p className="text-[14px] font-bold tracking-[0.06em] text-hot-deep uppercase">How it works</p>
          <h2 className="mt-2 max-w-[18ch] font-display text-[clamp(34px,4.4vw,58px)] leading-[1] font-extrabold tracking-[-0.035em] [text-wrap:balance]">
            From a hunch to a signed-off price, in three bowls.
          </h2>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-muted">
            Each step feeds the next. The sample workspace has all three finished, so you can taste the whole thing before you cook your own.
          </p>

          <div className="mt-14 space-y-16">
            <article className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <div className="font-display text-[64px] leading-none font-extrabold text-hot">1</div>
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Ask the study</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Send buyers a link with four Van Westendorp questions and watch answers arrive, or import results from any tool as CSV. Goldilocks draws the four curves and finds
                  the range of prices buyers accept.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">50 to 5,000 responses a study · split by segment</p>
              </div>
              <SurveySlip />
            </article>

            <article className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <div className={chunky + ' order-2 overflow-hidden lg:order-1'}>
                <div className="flex items-baseline justify-between border-b-2 border-line px-6 py-4">
                  <span className="font-display text-[17px] font-bold">{facts.scenario.name}</span>
                  <span className="text-[13px] text-muted">vs {facts.baseline.name.toLowerCase()}</span>
                </div>
                <table className="w-full text-[15px]">
                  <thead>
                    <tr className="text-left text-[12.5px] text-muted">
                      <th className="px-6 pt-3 pb-1 font-semibold">Tier</th>
                      <th className="px-6 pt-3 pb-1 text-right font-semibold">Today</th>
                      <th className="px-6 pt-3 pb-1 text-right font-semibold">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.scenario.tiers.map((t, i) => {
                      const b = facts.baseline.tiers[i];
                      const changed = b && b.price !== t.price;
                      return (
                        <tr key={t.id} className="border-t border-line">
                          <td className="px-6 py-3 font-medium">{t.name}</td>
                          <td className="px-6 py-3 text-right text-muted tabular">{b ? money(b.price) : '—'}</td>
                          <td className="px-6 py-3 text-right tabular">
                            <span className={changed ? 'rounded-full bg-gilt-bright px-2.5 py-1 font-bold' : ''}>{money(t.price)}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="grid grid-cols-2 border-t-2 border-line">
                  <div className="px-6 py-4">
                    <div className="text-[13px] text-muted">New MRR</div>
                    <div className="font-display text-[28px] font-extrabold tabular">
                      {mrrChange >= 0 ? '+' : ''}
                      {(mrrChange * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="border-l-2 border-line px-6 py-4">
                    <div className="text-[13px] text-muted">Trial-to-paid</div>
                    <div className="font-display text-[28px] font-extrabold tabular">
                      {convChange >= 0 ? '+' : ''}
                      {convChange.toFixed(1)} pts
                    </div>
                  </div>
                </div>
              </div>
              <div className="order-1 lg:order-2">
                <div className="font-display text-[64px] leading-none font-extrabold text-hot">2</div>
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Stir the packaging</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Change a tier’s price, seat limit or features. A sample market of 2,000 prospects re-decides what to buy on every change, so you see revenue, conversion and
                  cannibalization move before anything ships.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">Up to three scenarios against today’s pricing · starts from your study’s range</p>
              </div>
            </article>

            <article className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <div className="font-display text-[64px] leading-none font-extrabold text-hot">3</div>
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Serve the memo</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Pick a scenario and Goldilocks writes the recommendation: rationale, risks, an A/B price test with its sample size, grandfathering, rollout and a comms checklist.
                  Edit it, share a link or print it.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">Written from computed numbers only · Markdown, PDF, share link</p>
              </div>
              <div className="rounded-[26px] bg-ink p-7 text-canvas shadow-[0_8px_0_#f2a900]">
                <div className="text-[13px] font-semibold text-gilt-bright">Recommendation memo · sample</div>
                <h4 className="mt-2 font-display text-[28px] leading-tight font-extrabold">{facts.scenario.name}</h4>
                <p className="mt-3 text-[15.5px] leading-relaxed text-brand-100">
                  Move <strong className="font-semibold text-white">{facts.f.focusTier.name}</strong> from {money(facts.f.focusBaseTier.price)} to{' '}
                  <strong className="font-semibold text-white">{money(facts.f.focusTier.price)}</strong>, inside the acceptable range of {money(pmc)}–{money(pme).replace('$', '')}.
                  Modeled new MRR changes by {mrrChange >= 0 ? '+' : ''}
                  {(mrrChange * 100).toFixed(1)}%.
                </p>
                <div className="mt-5 border-t border-white/15 pt-4">
                  <div className="text-[13px] font-semibold text-gilt-bright">Price test</div>
                  <p className="mt-1 text-[15px] leading-relaxed text-brand-100">
                    {facts.f.perArm.toLocaleString()} trials per arm, about {facts.f.weeks} weeks at current volume.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Provenance */}
      <section className="bg-ink text-canvas">
        <div className="mx-auto grid max-w-[1180px] gap-12 px-5 py-20 md:px-10 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="font-display text-[clamp(34px,4.2vw,56px)] leading-[1] font-extrabold tracking-[-0.035em] [text-wrap:balance]">
              Every number comes with <span className="text-gilt-bright">the recipe.</span>
            </h2>
            <p className="mt-5 max-w-[40ch] text-[17px] leading-relaxed text-brand-200">
              Pricing gets decided with a spreadsheet and a gut call. Goldilocks shows its working, so you can defend the number when someone asks where it came from.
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
                <div className="flex items-center gap-2 font-display text-[17px] font-bold text-gilt-bright">
                  <Plus size={15} strokeWidth={3} aria-hidden />
                  {t}
                </div>
                <p className="mt-2 text-[15px] leading-relaxed text-brand-100">{b}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing preview */}
      <section className="mx-auto max-w-[1180px] px-5 py-20 md:px-10 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="max-w-[18ch] font-display text-[clamp(34px,4.2vw,54px)] leading-[1] font-extrabold tracking-[-0.035em] [text-wrap:balance]">
              Start free. Pay when you field your own study.
            </h2>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">
              Every plan has the study, the lab and the memo. Paid plans add seats, studies and responses, with a {TRIAL_DAYS}-day trial and no card to start.
            </p>
          </div>
          <BillingToggle value={billing} onChange={setBilling} />
        </div>
        <div className="mt-10">
          <PlanGrid billing={billing} />
        </div>
        <p className="mt-6 text-[15px] text-muted">
          Questions about seats, billing or cancelling?{' '}
          <Link to="/pricing" className="font-semibold text-ink underline underline-offset-2">
            See the full pricing page
          </Link>
          .
        </p>
      </section>

      {/* Fit + questions */}
      <section className="mx-auto grid max-w-[1180px] gap-14 px-5 pb-20 md:px-10 md:pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          <h2 className="font-display text-[clamp(30px,3.4vw,44px)] leading-[1.02] font-extrabold tracking-[-0.03em]">Made for the person who owns the price.</h2>
          <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-ink-2">
            Product marketers, product leaders and founders setting a price for the first time, or changing one before a packaging refresh.
          </p>
          <ul className="mt-6 space-y-3 text-[16px] text-ink-2">
            {['Launching a new plan or add-on', 'Moving features between tiers', 'Raising prices without losing deals', 'Defending a number to your CEO'].map((x) => (
              <li key={x} className="flex items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-full bg-gilt" aria-hidden />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-[20px] bg-surface px-6 py-5 ring-2 ring-line open:ring-ink">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-display text-[19px] font-bold">
                {q}
                <Plus size={20} className="shrink-0 text-hot transition-transform duration-200 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="mt-3 max-w-[62ch] text-[15.5px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Close */}
      <section className="px-5 pb-20 md:px-10">
        <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-8 rounded-[32px] bg-gilt-bright px-8 py-12 md:flex-row md:items-center md:px-12">
          <h2 className="max-w-[16ch] font-display text-[clamp(34px,4.2vw,54px)] leading-[1] font-extrabold tracking-[-0.035em]">Walk in with a price you can defend.</h2>
          <div>
            <div className="flex flex-wrap gap-3">
              <GiltLink to="/start?plan=team" size="lg">
                Start your free trial <ArrowRight size={17} />
              </GiltLink>
              <OutlineLink to="/tour">Take the tour</OutlineLink>
            </div>
            <p className="mt-3 text-[14px]">{TRIAL_DAYS}-day trial · no card needed · cancel anytime</p>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
