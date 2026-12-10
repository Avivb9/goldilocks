import clsx from 'clsx';
import { ArrowRight, Check } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { GiltLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { PLANS, SHOW_PLACEHOLDER_NOTICE } from '../data/pricing';

export function PricingPage() {
  useEffect(() => {
    document.title = 'Pricing | Goldilocks';
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-screen bg-surface text-ink">
      <SiteHeader />
      <section className="mx-auto max-w-[1280px] px-5 pt-16 pb-10 md:px-10">
        <h1 className="max-w-[16ch] font-display text-[clamp(42px,5.4vw,76px)] leading-[0.98] text-brand-900 [text-wrap:balance]">
          Priced per seat, like it should be.
        </h1>
        <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-ink-2">
          Start free on the sample workspace. Upgrade when you field a study of your own. Every plan includes the full method: study, lab and memo.
        </p>
        {SHOW_PLACEHOLDER_NOTICE && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-[3px] bg-gilt-wash px-3 py-1.5 text-[13px] text-gilt-deep ring-1 ring-[#ecd9a6] ring-inset">
            Prices shown are placeholders while plans are finalized.
          </p>
        )}
      </section>

      <section className="mx-auto max-w-[1280px] px-5 pb-20 md:px-10">
        <div className="grid border-t-2 border-brand-900 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p, i) => (
            <div
              key={p.id}
              className={clsx(
                'flex flex-col border-b border-line px-1 py-8 md:px-6 xl:border-b-0',
                i > 0 && 'xl:border-l',
                i % 2 === 1 && 'md:border-l',
                p.featured && 'bg-brand-900 text-white md:-mt-[2px] md:border-transparent',
              )}
            >
              <div className="flex items-baseline justify-between">
                <span className={clsx('font-serif text-[13px] italic', p.featured ? 'text-brand-200' : 'text-muted')}>Lot {i + 1}</span>
                {p.featured && <span className="rounded-[2px] bg-gilt px-1.5 py-0.5 text-[11.5px] font-semibold text-brand-950">Most teams</span>}
              </div>
              <h2 className={clsx('mt-2 font-display text-[32px] leading-none', p.featured ? 'text-white' : 'text-brand-900')}>{p.name}</h2>
              <div className="mt-5 flex items-baseline gap-2">
                <span className={clsx('font-serif text-[44px] leading-none tabular', p.featured ? 'text-gilt-bright' : 'text-ink')}>
                  {p.price === null ? 'Custom' : `$${p.price}`}
                </span>
              </div>
              <div className={clsx('mt-1 text-[13px]', p.featured ? 'text-brand-200' : 'text-muted')}>{p.unit}</div>
              <p className={clsx('mt-4 min-h-[3em] text-[14.5px] leading-relaxed', p.featured ? 'text-brand-100' : 'text-ink-2')}>{p.blurb}</p>
              <ul className="mt-5 space-y-2.5 text-[14px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check size={15} className={clsx('mt-0.5 shrink-0', p.featured ? 'text-gilt-bright' : 'text-gilt-deep')} strokeWidth={2.5} aria-hidden />
                    <span className={p.featured ? 'text-white' : 'text-ink-2'}>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-8">
                {p.id === 'business' ? (
                  <a
                    href="mailto:hello@avivbraun.com?subject=Goldilocks%20Business"
                    className="press flex h-11 items-center justify-center rounded-[3px] border border-brand-800 text-[14.5px] font-semibold text-brand-900 hover:bg-brand-50"
                  >
                    {p.cta}
                  </a>
                ) : p.featured ? (
                  <GiltLink to="/start" className="w-full">
                    {p.cta} <ArrowRight size={15} />
                  </GiltLink>
                ) : (
                  <Link
                    to="/start"
                    className="press flex h-11 items-center justify-center rounded-[3px] border border-brand-800 text-[14.5px] font-semibold text-brand-900 hover:bg-brand-50"
                  >
                    {p.cta}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[13.5px] text-muted">Annual billing saves two months on Starter and Team. Prices exclude tax.</p>
      </section>

      <section className="border-t border-line bg-canvas">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 md:grid-cols-3 md:px-10">
          {[
            ['What counts as a seat?', 'Anyone who can edit studies, scenarios or memos. Viewers who only read a shared memo are free.'],
            ['Do respondents cost anything?', 'No. Responses count toward your plan’s yearly allowance, and survey takers never need an account.'],
            ['Can I try it with my own data?', 'Yes. The Free plan runs one study of up to 50 responses, or import a CSV you already have.'],
          ].map(([q, a]) => (
            <div key={q}>
              <h3 className="font-serif text-[19px] text-ink">{q}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{a}</p>
            </div>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
