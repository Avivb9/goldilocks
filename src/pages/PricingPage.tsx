import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BillingToggle } from '../components/marketing/BillingToggle';
import { PlanGrid } from '../components/marketing/PlanGrid';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { BILLING_FAQ, SHOW_PLACEHOLDER_NOTICE, TRIAL_DAYS, type Billing } from '../data/pricing';

export function PricingPage() {
  const [billing, setBilling] = useState<Billing>('monthly');
  useEffect(() => {
    document.title = 'Pricing | Goldilocks';
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-screen bg-surface text-ink">
      <SiteHeader />
      <section className="mx-auto max-w-[1280px] px-5 pt-16 pb-10 md:px-10">
        <h1 className="max-w-[20ch] font-display text-[clamp(42px,5.4vw,76px)] leading-[0.98] text-brand-900 [text-wrap:balance]">
          Your first study is free. Plans start at $10 a month.
        </h1>
        <p className="mt-5 max-w-[58ch] text-[17px] leading-relaxed text-ink-2">
          Try Starter or Team free for {TRIAL_DAYS} days, no card needed. Every plan includes the survey, the result, the packaging lab and the memo.
          Pick by how many studies you run at once and how many answers each one needs.
        </p>
        {SHOW_PLACEHOLDER_NOTICE && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-gilt-wash px-3 py-1.5 text-[13px] text-gilt-deep ring-1 ring-[#ecd9a6] ring-inset">
            Prices shown are placeholders while plans are finalized.
          </p>
        )}
        <div className="mt-8">
          <BillingToggle value={billing} onChange={setBilling} />
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 pb-16 md:px-10">
        <PlanGrid billing={billing} />
        <p className="mt-6 text-[13.5px] text-muted">Prices in US dollars, excluding tax. Paying yearly saves 20%.</p>
      </section>

      <section className="border-t border-line bg-canvas">
        <div className="mx-auto max-w-[1280px] px-5 py-16 md:px-10 md:py-20">
          <h2 className="font-display text-[clamp(28px,3vw,40px)] leading-tight text-brand-900">Which plan is right for me?</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              ['You’re pricing one product, mostly alone.', 'Starter. Two studies at a time is enough to test a price, then a revised one.'],
              ['You’re pricing several plans or products.', 'Team. Ten studies can be live at once, with up to 5,000 answers in each.'],
              ['You’re learning the method first.', 'Free. The sample workspace has a finished study, two scenarios and a memo to look through.'],
            ].map(([q, a]) => (
              <div key={q} className="border-t border-line-strong pt-4">
                <h3 className="font-serif text-[19px] leading-snug text-ink">{q}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1280px] gap-12 px-5 py-16 md:px-10 md:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <h2 className="font-display text-[clamp(28px,3vw,40px)] leading-tight text-brand-900">Billing questions</h2>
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
          {BILLING_FAQ.map(([q, a]) => (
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
      <SiteFooter />
    </div>
  );
}
