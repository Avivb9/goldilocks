import clsx from 'clsx';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS, seatPrice, type Billing } from '../../data/pricing';
import { GiltLink } from './Site';

const SALES_MAIL = 'mailto:hello@avivbraun.com?subject=Goldilocks%20Business';

export function PlanGrid({ billing }: { billing: Billing }) {
  return (
    <div className="grid border-t-2 border-brand-900 md:grid-cols-2 xl:grid-cols-4">
      {PLANS.map((p, i) => {
        const price = seatPrice(p, billing);
        const to = `/start?plan=${p.id}`;
        return (
          <div
            key={p.id}
            className={clsx(
              'flex flex-col border-b border-line px-1 py-8 md:px-6 xl:border-b-0',
              i > 0 && 'xl:border-l',
              i % 2 === 1 && 'md:border-l',
              p.featured && 'bg-brand-900 px-5 text-white md:-mt-[2px] md:border-transparent',
            )}
          >
            <div className="flex items-baseline justify-between">
              <span className={clsx('font-serif text-[13px] italic', p.featured ? 'text-brand-200' : 'text-muted')}>Lot {i + 1}</span>
              {p.featured && <span className="rounded-[2px] bg-gilt px-1.5 py-0.5 text-[11.5px] font-semibold text-brand-950">Best fit for most teams</span>}
            </div>
            <h3 className={clsx('mt-2 font-display text-[32px] leading-none', p.featured ? 'text-white' : 'text-brand-900')}>{p.name}</h3>
            <div className="mt-5 flex items-baseline gap-2">
              <span className={clsx('font-serif text-[44px] leading-none tabular', p.featured ? 'text-gilt-bright' : 'text-ink')}>
                {price === null ? 'Custom' : `$${price}`}
              </span>
              {billing === 'annual' && p.price !== null && p.price > 0 && (
                <span className={clsx('font-serif text-[18px] line-through tabular', p.featured ? 'text-brand-300' : 'text-faint')}>${p.price}</span>
              )}
            </div>
            <div className={clsx('mt-1 text-[13px]', p.featured ? 'text-brand-200' : 'text-muted')}>
              {p.unit}
              {billing === 'annual' && p.price ? ', billed yearly' : ''}
            </div>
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
                  href={SALES_MAIL}
                  className="press flex h-11 items-center justify-center rounded-[3px] border border-brand-800 text-[14.5px] font-semibold text-brand-900 hover:bg-brand-50"
                >
                  {p.cta}
                </a>
              ) : p.featured ? (
                <GiltLink to={to} className="w-full">
                  {p.cta} <ArrowRight size={15} />
                </GiltLink>
              ) : (
                <Link
                  to={to}
                  className="press flex h-11 items-center justify-center rounded-[3px] border border-brand-800 text-[14.5px] font-semibold text-brand-900 hover:bg-brand-50"
                >
                  {p.cta}
                </Link>
              )}
              <p className={clsx('mt-2.5 text-center text-[12.5px]', p.featured ? 'text-brand-200' : 'text-muted')}>
                {p.trial ? 'No card needed. Cancel anytime.' : p.id === 'free' ? 'No card, no time limit.' : 'Reply within one working day.'}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
