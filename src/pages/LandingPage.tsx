import { ArrowRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BillingToggle } from '../components/marketing/BillingToggle';
import { LevelFigure, useSampleVW } from '../components/marketing/LevelFigure';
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
        <span className="text-[13px] text-muted">about a minute</span>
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
  ['Where the price comes from', 'Competitor pages and a guess', 'What your buyers say is too cheap and too expensive'],
  ['Seeing the trade-off', 'A tab of guesses nobody updates', 'Try a price and see modeled revenue and conversion'],
  ['Getting agreement', 'A slide that starts a debate', 'A memo that shows where its numbers came from'],
  ['Before you roll it out', 'Hope', 'A price test plan with a sample size'],
];

const FAQ: [string, string][] = [
  [
    'What is a Van Westendorp study?',
    'A survey method that asks buyers four price questions: too cheap, a bargain, getting expensive, too expensive. Where the answers cross, you get the range of prices they accept and the price the fewest people object to.',
  ],
  [
    'Do I need to find the buyers myself?',
    'Yes. Send the survey link to customers, trial users or people you recruit, or import answers you already have. To see the method first, open the sample study. It has 212 simulated answers.',
  ],
  ['How long does a study take?', 'Setting up takes about 10 minutes, and each buyer needs about a minute to answer. How fast answers arrive depends on who you send it to. Goldilocks recommends a price from 50 answers.'],
  [
    'What happens when my trial ends?',
    `Nothing is charged automatically. After ${TRIAL_DAYS} days you pick a paid plan or carry on with Free, and your studies, scenarios and memos stay where they are.`,
  ],
  ['I already ran a survey. Can I use it?', 'Yes. Import the four answers as CSV from any survey tool. Rows that can’t be read are listed with the reason.'],
  [
    'Where does my data live?',
    'Your workspace is saved to your account so it follows you across devices. Survey answers are stored with the study they belong to, and the people who answer never need an account.',
  ],
];

export function LandingPage() {
  useTitle("Goldilocks | Know what price your buyers will accept");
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
      <div className="level">
        <SiteHeader />

        <section className="mx-auto max-w-[1280px] px-5 pt-10 pb-14 md:px-10 md:pt-16 md:pb-20">
          <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-end">
            <h1 className="font-display text-[clamp(36px,4.9vw,68px)] leading-[1.03] tracking-[-0.035em] [text-wrap:balance]">
              Know what price your buyers will accept, before you announce it.
            </h1>
            <div>
              <p className="max-w-[44ch] text-[17.5px] leading-relaxed text-ink-2">
                Send four questions to your buyers. Goldilocks turns the answers into a price range you can defend.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                <GiltLink to="/studies/new" size="lg">
                  Create my price survey <ArrowRight size={17} />
                </GiltLink>
                <Link to="/studies/pro-q3/analysis" className="text-[16px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-pine">
                  See a finished example
                </Link>
              </div>
              <p className="mt-4 text-[14px] text-muted">Set up in 10 minutes. No card.</p>
            </div>
          </div>
          <div className="mt-10 md:mt-14">
            <LevelFigure />
          </div>
        </section>
      </div>

      {/* What you get */}
      <section aria-label="What you get" className="mx-auto max-w-[1180px] px-5 pt-16 md:px-10">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['4 questions', 'per buyer, about a minute'],
            ['2,000 simulated buyers', 'to try prices and features on before you ship them'],
            ['1 memo', 'with the reasons, the risks and a price test plan'],
            ['Since 1976', 'when Peter van Westendorp published the method'],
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
              Someone shares three competitor pricing pages. Someone else says customers would pay double. A round number wins. Six months later, nobody can say why.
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
            From a guess to a price you can explain, in three steps.
          </h2>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-muted">
            Each step feeds the next. The sample workspace has all three finished, so you can look before you start your own.
          </p>

          <div className="mt-14 space-y-16">
            <article className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <div className="font-display text-[64px] leading-none font-extrabold text-hot">1</div>
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Ask your buyers</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Send buyers a link with four price questions, or import answers from any survey tool as a CSV. Goldilocks finds the range of prices they accept.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">Up to 5,000 answers a study · split by segment</p>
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
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Try prices and features</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Change a plan’s price, seat limit or features. A simulated market of 2,000 buyers decides again on every change, so you can compare modeled revenue and conversion before
                  anything ships. It is an example market, not your own customers.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">Up to three options against today’s pricing · start from your study’s range</p>
              </div>
            </article>

            <article className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <div className="font-display text-[64px] leading-none font-extrabold text-hot">3</div>
                <h3 className="mt-2 font-display text-[34px] leading-tight font-extrabold tracking-[-0.02em]">Write the recommendation</h3>
                <p className="mt-3 max-w-[46ch] text-[16.5px] leading-relaxed text-ink-2">
                  Pick an option and Goldilocks drafts the memo: the reasons, the risks, a price test with its sample size, a rollout plan and a checklist.
                  Edit it, copy it or print it.
                </p>
                <p className="mt-4 text-[14.5px] text-muted">Built from your study and your scenario · Markdown or PDF</p>
              </div>
              <div className="rounded-[26px] bg-ink p-7 text-canvas shadow-[0_8px_0_#f2a900]">
                <div className="text-[13px] font-semibold text-gilt-bright">Recommendation memo · sample</div>
                <h4 className="mt-2 font-display text-[28px] leading-tight font-extrabold">{facts.scenario.name}</h4>
                <p className="mt-3 text-[15.5px] leading-relaxed text-brand-100">
                  Move <strong className="font-semibold text-white">{facts.f.focusTier.name}</strong> from {money(facts.f.focusBaseTier.price)} to{' '}
                  <strong className="font-semibold text-white">{money(facts.f.focusTier.price)}</strong>, inside the accepted range of {money(pmc)}–{money(pme).replace('$', '')}.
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
              Every number shows <span className="text-gilt-bright">how it was made.</span>
            </h2>
            <p className="mt-5 max-w-[40ch] text-[17px] leading-relaxed text-brand-200">
              When someone asks where the price came from, open the method and show them.
            </p>
          </div>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {[
              ['Curves you can check', 'The four curves behind the result are one click away, with every answer that made them.'],
              ['Extreme answers, in the open', 'Answers far from everyone else’s are left out and counted. One switch puts them back.'],
              ['No price from too few answers', 'Below 50 answers you see the curves, but Goldilocks does not recommend a price.'],
              ['A test plan with a sample size', 'The memo works out how many trials a price test needs, and about how many weeks that takes.'],
              ['Sample data stays separate', 'Simulated answers are labeled, and they can never join a study of your own.'],
              ['Your data, your tools', 'Bring answers from any survey tool as a CSV, and export yours at any time.'],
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
              Your first study is free.
            </h2>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">
              Free covers one live study with up to 50 answers. Paid plans add more live studies and more answers, with a {TRIAL_DAYS}-day trial and no card to start.
            </p>
          </div>
          <BillingToggle value={billing} onChange={setBilling} />
        </div>
        <div className="mt-10">
          <PlanGrid billing={billing} />
        </div>
        <p className="mt-6 text-[15px] text-muted">
          Questions about billing or cancelling?{' '}
          <Link to="/pricing" className="font-semibold text-ink underline underline-offset-2">
            See the full pricing page
          </Link>
          .
        </p>
      </section>

      {/* Fit + questions */}
      <section className="mx-auto grid max-w-[1180px] gap-14 px-5 pb-20 md:px-10 md:pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          <h2 className="font-display text-[clamp(30px,3.4vw,44px)] leading-[1.02] font-extrabold tracking-[-0.03em]">For the person who has to name the price.</h2>
          <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-ink-2">
            Product marketers, product leaders and founders setting a price for the first time, or changing one before a packaging refresh.
          </p>
          <ul className="mt-6 space-y-3 text-[16px] text-ink-2">
            {['Launching a new plan or add-on', 'Moving features between tiers', 'Raising an existing price', 'Explaining a price to your CEO'].map((x) => (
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
          <h2 className="max-w-[16ch] font-display text-[clamp(34px,4.2vw,54px)] leading-[1] font-extrabold tracking-[-0.035em]">Find out what your buyers will accept.</h2>
          <div>
            <div className="flex flex-wrap gap-3">
              <GiltLink to="/studies/new" size="lg">
                Create my price survey <ArrowRight size={17} />
              </GiltLink>
              <OutlineLink to="/studies/pro-q3/analysis">See a finished example</OutlineLink>
            </div>
            <p className="mt-3 text-[14px]">Set up in 10 minutes. No card.</p>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
