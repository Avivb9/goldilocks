import { Plus } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PlanGrid } from '../components/marketing/PlanGrid';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { billingQuestions, NOT_OPEN, PROJECT_PRICE, TEAM_PRICE } from '../data/pricing';
import { useSwitchedOn } from '../lib/switchedOn';

const h2 = 'font-display text-[clamp(28px,3vw,40px)] leading-tight text-ink';
const WHICH: [string, string][] = [
  ['You have one price to decide.', 'One project. Run the survey first and look at the price it finds. Pay only if you want the whole page.'],
  ['You price something most months.', `Team. From two projects in the same month it costs less than paying for each, $${TEAM_PRICE.monthly} instead of $${PROJECT_PRICE * 2}.`],
  ['You want to see how it works.', 'Free. Look through the finished example, or run a small survey of your own.'],
];

export function PricingPage() {
  const on = useSwitchedOn();
  useEffect(() => {
    document.title = 'Pricing | Goldilocks';
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <section className="mx-auto max-w-[1280px] px-5 pt-12 pb-9 md:px-10 md:pt-16">
        <h1 className="max-w-[21ch] font-display text-[clamp(34px,4.4vw,60px)] leading-[1.05] tracking-[-0.035em] text-ink text-balance">
          Your first survey is free. The full recommendation is ${PROJECT_PRICE}, once.
        </h1>
        <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-ink-2">
          See the price your buyers accept, and why, before you pay anything. Then decide if you want the risks, the price test and a page your team can decide on.
        </p>
        {on.notYet && <p className="mt-6 max-w-[74ch] rounded-[10px] bg-sunken px-4 py-3 text-[15px] leading-relaxed text-ink-2">{NOT_OPEN}</p>}
      </section>

      <section className="mx-auto max-w-[1280px] px-5 pb-16 md:px-10" aria-label="Plans">
        <PlanGrid />
        <p className="mt-6 max-w-[80ch] text-[14px] leading-relaxed text-muted">
          Prices are in US dollars, before tax. Need more than Team includes?{' '}
          <a className="font-semibold text-pine underline underline-offset-4" href="mailto:hello@avivbraun.com?subject=Goldilocks%20for%20a%20larger%20team">
            Write to us
          </a>{' '}
          and say what you are pricing.
        </p>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[1280px] px-5 py-16 md:px-10 md:py-20">
          <h2 className={h2}>Which plan is right for me?</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {WHICH.map(([q, a]) => (
              <div key={q} className="border-t border-line-strong pt-4">
                <h3 className="text-[19px] leading-snug text-ink">{q}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1280px] gap-12 px-5 py-16 md:px-10 md:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <h2 className={h2}>Questions about paying</h2>
          <p className="mt-3 max-w-[36ch] text-[15px] leading-relaxed text-ink-2">
            Something else? Write to{' '}
            <a className="font-semibold text-brand-800 underline" href="mailto:hello@avivbraun.com?subject=Goldilocks%20billing">
              hello@avivbraun.com
            </a>
            .
          </p>
          <Link to="/tour" className="mt-6 inline-block text-[14.5px] font-semibold text-brand-800 underline underline-offset-4">
            Not sure yet? Take the two-minute tour
          </Link>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {billingQuestions(on).map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[19px] text-ink">
                {q}
                <Plus size={18} className="shrink-0 text-pine transition-transform duration-200 group-open:rotate-45" aria-hidden />
              </summary>
              <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
