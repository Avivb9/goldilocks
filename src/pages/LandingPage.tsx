import { ArrowRight, Check, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BillingToggle } from '../components/marketing/BillingToggle';
import { LevelFigure, useSampleVW } from '../components/marketing/LevelFigure';
import { PlanGrid } from '../components/marketing/PlanGrid';
import { PrimaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { PLANS, TRIAL_DAYS, type Billing } from '../data/pricing';
import { defaultQuestions, seedScenarios, seedStudies } from '../data/seed';
import { money } from '../logic/format';
import { FEATURE_NAME } from '../data/features';
import { memoFacts } from '../logic/memo';
import type { SurveyQuestions } from '../logic/types';

function useTitle(t: string) {
  useEffect(() => {
    document.title = t;
  }, [t]);
}

function useHashScroll() {
  const { hash } = useLocation();
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [hash]);
}

const h2 = 'font-display text-[clamp(28px,3.4vw,44px)] leading-[1.06] [text-wrap:balance]';
const wrap = 'mx-auto max-w-[1280px] px-5 md:px-10';

const STEPS: [string, string][] = [
  ['Ask your buyers', 'Send a survey link with four price questions, or import answers you already have as a CSV file.'],
  ['See the range', 'Read the lowest and highest price buyers accept, and the one the fewest people object to.'],
  ['Compare packages', 'Change prices, seat limits and features, and see how an example market of 2,000 simulated buyers reacts.'],
  ['Take the recommendation', 'Get a written memo with the reasons, the risks and a price test plan. Edit it, copy it or print it.'],
];

const QUESTION_LABELS: [keyof SurveyQuestions, string][] = [
  ['tooCheap', 'Too cheap'],
  ['cheap', 'A bargain'],
  ['expensive', 'Getting expensive'],
  ['tooExpensive', 'Too expensive'],
];

const CAN = [
  'The lowest and highest price your buyers say they accept.',
  'How that range differs between small, mid-size and large companies.',
  'Which answers were left out as extreme, and what changes if you put them back.',
];
const CANNOT = [
  'What people will really pay. Answers are opinions, so the memo includes a price test.',
  'A price from a handful of answers. Goldilocks waits for 50 before it recommends one.',
  'How your own market reacts to a new package. That part uses simulated buyers, and says so.',
];

const FAQ: [string, string][] = [
  [
    'What method is this?',
    'Van Westendorp, a survey method published in 1976. It asks four price questions: too cheap, a bargain, getting expensive, too expensive. The points where the answers cross give the range people accept.',
  ],
  [
    'Do I need to find the buyers myself?',
    'Yes. Send the survey link to customers, trial users or people you recruit, or import answers you already have. To see the method first, open the finished example. It has 212 simulated answers.',
  ],
  ['How long does a study take?', 'Setting up takes about 10 minutes, and each buyer needs about a minute to answer. How fast answers arrive depends on who you send it to.'],
  [
    'What happens when my trial ends?',
    `Nothing is charged automatically. After ${TRIAL_DAYS} days you pick a paid plan or carry on with Free, and your studies, scenarios and memos stay where they are.`,
  ],
  [
    'Where does my data live?',
    'Until you create an account, your work stays in the browser you are using. With an account, it is saved there and opens on any device. The people who answer your survey never need an account.',
  ],
  ['Can I invite my team?', 'Not yet. Each account is for one person. You can copy, print or save the memo and send it to anyone.'],
];

/** The recommendation a study ends in, built from the sample study and the sample scenario. */
function MemoSheet() {
  const vw = useSampleVW();
  const { f, scenario, baseline } = useMemo(() => {
    const studies = seedStudies();
    const scenarios = seedScenarios();
    return { f: memoFacts({ scenario: scenarios[1], baseline: scenarios[0], study: studies[0] }), scenario: scenarios[1], baseline: scenarios[0] };
  }, []);
  const pmc = Math.round(vw.pmc ?? 0);
  const pme = Math.round(vw.pme ?? 0);
  const mrr = (f.result.mrr - f.baseResult.mrr) / f.baseResult.mrr;
  const price = f.focusTier.price;
  const inside = price >= pmc && price <= pme;
  const lo = pmc * 0.5;
  const hi = pme * 1.35;
  const pct = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const added = f.focusTier.features.filter((x) => !f.focusBaseTier.features.includes(x)).map((x) => FEATURE_NAME[x]);
  const label = 'text-[13.5px] text-muted';
  return (
    <article aria-label="Sample recommendation" className="rounded-[10px] border border-line-strong bg-surface p-6 md:p-10">
      <p className={label}>Recommendation. Sample data, simulated answers.</p>
      <h3 className="mt-3 font-display text-[clamp(24px,2.6vw,34px)] leading-[1.12] [text-wrap:balance]">
        Move {f.focusTier.name} from {money(f.focusBaseTier.price)} to {money(price)} a month{added.length > 0 && `, with ${added.join(' and ')} included`}.
      </h3>
      <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-2">
        Buyers accept {money(pmc)} to {money(pme)}. {money(price)} is {inside ? 'inside' : 'outside'} that range. In the simulated market, new monthly revenue {mrr >= 0 ? 'rises' : 'falls'} by {Math.abs(mrr * 100).toFixed(1)}%.
      </p>

      <div className="mt-7" aria-hidden>
        <div className="relative mb-3 h-5 text-[13.5px] tabular">
          <span className="absolute -translate-x-1/2 font-semibold whitespace-nowrap" style={{ left: pct(price) }}>{money(price)} proposed</span>
        </div>
        <div className="relative h-7 rounded-[6px] border border-line-strong bg-canvas">
          <div className="absolute inset-y-0 border-x border-ink bg-vial" style={{ left: pct(pmc), right: `calc(100% - ${pct(pme)})` }} />
          <div className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 bg-ink" style={{ left: pct(price) }} />
        </div>
        <div className="relative mt-3 h-5 text-[13.5px] tabular">
          <span className="absolute text-muted" style={{ left: pct(pmc) }}>{money(pmc)}</span>
          <span className="absolute -translate-x-full text-muted" style={{ left: pct(pme) }}>{money(pme)}</span>
        </div>
      </div>

      <div className="mt-7 grid gap-x-10 gap-y-7 border-t border-line pt-6 sm:grid-cols-2">
        <table className="w-full self-start text-[15px]">
          <thead>
            <tr className={label}>
              <th className="pb-2 text-left font-normal">Plan</th>
              <th className="pb-2 text-right font-normal">Today</th>
              <th className="pb-2 text-right font-normal">Proposed</th>
            </tr>
          </thead>
          <tbody>
            {scenario.tiers.map((t, i) => {
              const b = baseline.tiers[i];
              const changed = b && b.price !== t.price;
              return (
                <tr key={t.id} className="border-t border-line">
                  <td className="py-2">{t.name}</td>
                  <td className="py-2 text-right text-muted tabular">{b ? money(b.price) : ''}</td>
                  <td className={changed ? 'py-2 text-right font-semibold tabular' : 'py-2 text-right tabular'}>{money(t.price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div>
          <h4 className={label}>Before you roll it out</h4>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
            Test the new price with {f.perArm.toLocaleString()} trials in each group. At the sample company’s volume, that takes about {f.weeks} weeks.
          </p>
        </div>
      </div>
    </article>
  );
}

export function LandingPage() {
  useTitle('Goldilocks | Know what price your buyers will accept');
  useHashScroll();
  const [billing, setBilling] = useState<Billing>('monthly');
  const questions = defaultQuestions();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main>
        <section className={`${wrap} pt-9 pb-12 md:pt-16 md:pb-24`}>
          <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-end">
            <h1 className="font-display text-[clamp(36px,4.9vw,68px)] leading-[1.03] tracking-[-0.035em] [text-wrap:balance]">
              Know what price your buyers will accept, before you announce it.
            </h1>
            <div>
              <p className="max-w-[44ch] text-[17.5px] leading-relaxed text-ink-2">
                Send four questions to your buyers. Goldilocks turns the answers into a price range you can defend.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                <PrimaryLink to="/studies/new" size="lg">
                  Create my price survey <ArrowRight size={17} />
                </PrimaryLink>
                <Link to="/studies/pro-q3/analysis" className="text-[16px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-pine">
                  See a finished example
                </Link>
              </div>
              <p className="mt-4 text-[14px] text-muted">Takes about 10 minutes. Sending it needs a free account, no card.</p>
            </div>
          </div>
          <div className="mt-10 md:mt-14">
            <LevelFigure />
          </div>
        </section>

        {/* What you get */}
        <section className="border-t border-line bg-sunken">
          <div className={`${wrap} grid gap-x-16 gap-y-10 py-12 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]`}>
            <div>
              <h2 className={h2}>You know how the pricing meeting goes.</h2>
              <p className="mt-5 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">
                Someone shares three competitor pricing pages. Someone else says customers would pay double. A round number wins, and six months later nobody can say why.
              </p>
              <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">
                Bring this instead: a price, the range behind it and a plan to test it.
              </p>
            </div>
            <MemoSheet />
          </div>
        </section>

        {/* How it works */}
        <section id="method" className="scroll-mt-4 border-t border-line bg-surface">
          <div className={`${wrap} py-12 md:py-24`}>
            <h2 className={h2}>How it works</h2>
            <ol className="mt-8 grid border-t border-line-strong md:mt-10 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="flex gap-4 border-b border-line py-5 lg:block lg:border-b-0 lg:py-6 lg:pr-8">
                  <span className="w-5 shrink-0 text-[17px] font-semibold text-pine tabular">{i + 1}</span>
                  <div>
                    <h3 className="text-[18px] leading-snug font-semibold lg:mt-3">{title}</h3>
                    <p className="mt-1.5 max-w-[34ch] text-[15.5px] leading-relaxed text-ink-2">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/tour" className="mt-6 inline-block text-[16px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-pine">
              Take the product tour
            </Link>
          </div>
        </section>

        {/* The four questions */}
        <section className="border-t border-line">
          <div className={`${wrap} grid gap-x-16 gap-y-8 py-12 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]`}>
            <div>
              <h2 className={h2}>The four questions your buyers see</h2>
              <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">They type four prices. It takes about a minute, and they don’t need an account.</p>
            </div>
            <ol className="border-t border-line-strong">
              {QUESTION_LABELS.map(([k, name]) => (
                <li key={k} className="grid gap-x-8 gap-y-1 border-b border-line py-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <span className="text-[15.5px] font-semibold">{name}</span>
                  <span className="text-[16px] leading-relaxed text-ink-2">{questions[k].replace(/\{product\}/g, 'your product')}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Limits */}
        <section className="border-t border-line bg-surface">
          <div className={`${wrap} py-12 md:py-24`}>
            <h2 className={h2}>What this can and can’t tell you</h2>
            <div className="mt-8 grid gap-x-16 gap-y-10 md:grid-cols-2">
              {(
                [
                  ['It can show you', CAN, Check, 'text-pine'],
                  ['It can’t show you', CANNOT, X, 'text-dear'],
                ] as const
              ).map(([title, list, Icon, tone]) => (
                <div key={title}>
                  <h3 className="text-[18px] font-semibold">{title}</h3>
                  <ul className="mt-3 border-t border-line-strong">
                    {list.map((x) => (
                      <li key={x} className="flex gap-3 border-b border-line py-3.5 text-[16px] leading-relaxed text-ink-2">
                        <Icon size={17} className={`mt-1 shrink-0 ${tone}`} aria-hidden />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="border-t border-line">
          <div className={`${wrap} py-12 md:py-24`}>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className={h2}>Your first study is free</h2>
                <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">
                  Free covers one live study with up to 50 answers. Paid plans allow more studies and more answers, with a {TRIAL_DAYS}-day trial.
                </p>
              </div>
              <div className="hidden md:block">
                <BillingToggle value={billing} onChange={setBilling} />
              </div>
            </div>
            <div className="mt-8 hidden md:block">
              <PlanGrid billing={billing} />
            </div>
            {/* On a phone, four full cards push everything else off the page. */}
            <ul className="mt-6 border-t border-line-strong md:hidden">
              {PLANS.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-6 border-b border-line py-3.5">
                  <div>
                    <h3 className="text-[17px] font-semibold">{p.name}</h3>
                    <p className="mt-0.5 text-[15px] leading-snug text-muted">{p.features.filter((x) => /live stud|answers/.test(x)).join('. ')}.</p>
                  </div>
                  <span className="shrink-0 text-right text-[17px] font-semibold tabular">
                    {p.price === null ? 'Custom' : `$${p.price}`}
                    {!!p.price && <span className="block text-[13px] font-normal text-muted">a month</span>}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[15px] text-muted">
              <Link to="/pricing" className="font-semibold text-ink underline underline-offset-2">
                Compare plans in full
              </Link>
              , including yearly prices, billing and cancelling.
            </p>
          </div>
        </section>

        {/* Questions */}
        <section className="border-t border-line bg-surface">
          <div className={`${wrap} grid gap-x-16 gap-y-8 py-12 md:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]`}>
            <h2 className={h2}>Questions</h2>
            <div className="border-t border-line-strong">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[17px] font-semibold">
                    {q}
                    <Plus size={18} className="shrink-0 text-pine transition-transform duration-200 group-open:rotate-45" aria-hidden />
                  </summary>
                  <p className="max-w-[62ch] pb-5 text-[16px] leading-relaxed text-ink-2">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Close */}
        <section className="border-t border-line bg-sunken">
          <div className={`${wrap} flex flex-col gap-8 py-12 md:flex-row md:items-end md:justify-between md:py-20`}>
            <h2 className={`${h2} max-w-[18ch]`}>Find out what your buyers will accept.</h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <PrimaryLink to="/studies/new" size="lg">
                Create my price survey <ArrowRight size={17} />
              </PrimaryLink>
              <Link to="/studies/pro-q3/analysis" className="text-[16px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-pine">
                See a finished example
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
