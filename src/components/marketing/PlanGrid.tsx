import clsx from 'clsx';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { openPortal, startCheckout, useCloud } from '../../lib/cloud';
import { PLANS, seatPrice, type Billing } from '../../data/pricing';
import { GiltLink } from './Site';

const SALES_MAIL = 'mailto:hello@avivbraun.com?subject=Goldilocks%20Business';

/** Signed-in buyers go straight to checkout (or the billing portal) instead of the sign-up form. */
function BuyButton({ plan, billing, featured, label }: { plan: string; billing: Billing; featured?: boolean; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const account = useCloud((s) => s.account);
  const subscribed = !!account?.hasBilling && ['active', 'past_due', 'trialing'].includes(account.status);
  const current = subscribed && account?.plan === plan;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (subscribed) await openPortal();
      else await startCheckout(plan, billing);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Checkout is unavailable right now.');
      setBusy(false);
    }
  };
  return (
    <>
      <button
        onClick={go}
        disabled={busy}
        className={clsx(
          'press flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold disabled:opacity-70',
          featured ? 'bg-hot text-white shadow-[0_4px_0_#f2a900] hover:bg-hot-deep' : 'border-2 border-ink text-ink hover:bg-gilt-wash',
        )}
      >
        {busy && <Loader2 size={15} className="animate-spin" />}
        {current ? 'Manage your plan' : subscribed ? `Switch to ${label}` : `Choose ${label}`}
      </button>
      {err && (
        <p role="alert" className={clsx('mt-2 text-center text-[12.5px]', featured ? 'text-[#ffd0c9]' : 'text-[#a8261b]')}>
          {err}
        </p>
      )}
    </>
  );
}

export function PlanGrid({ billing }: { billing: Billing }) {
  const hasAccount = useCloud((s) => !!s.account);
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {PLANS.map((p, i) => {
        const price = seatPrice(p, billing);
        const to = `/start?plan=${p.id}`;
        return (
          <div
            key={p.id}
            className={clsx(
              'flex flex-col rounded-[24px] border-2 px-6 py-7',
              p.featured
                ? 'border-ink bg-ink text-white shadow-[0_8px_0_#f2a900] xl:-translate-y-2'
                : 'border-line-strong bg-surface',
            )}
          >
            <div className="flex items-baseline justify-between">
              <span className={clsx('font-serif text-[13px]', p.featured ? 'text-brand-200' : 'text-muted')}>{['Small bowl', 'Medium bowl', 'Just right', 'Big pot'][i] ?? p.name}</span>
              {p.featured && <span className="rounded-full bg-gilt-bright px-2.5 py-0.5 text-[11.5px] font-semibold text-brand-950">Best fit for most teams</span>}
            </div>
            <h3 className={clsx('mt-2 font-display text-[32px] leading-none', p.featured ? 'text-white' : 'text-brand-900')}>{p.name}</h3>
            <div className="mt-5 flex items-baseline gap-2">
              <span className={clsx('font-display text-[46px] font-extrabold leading-none tabular', p.featured ? 'text-gilt-bright' : 'text-ink')}>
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
                  className="press flex h-11 items-center justify-center rounded-full border-2 border-ink text-[14.5px] font-semibold text-ink hover:bg-gilt-wash"
                >
                  {p.cta}
                </a>
              ) : hasAccount && p.trial ? (
                <BuyButton plan={p.id} billing={billing} featured={p.featured} label={p.name} />
              ) : hasAccount && p.id === 'free' ? (
                <Link
                  to="/studies"
                  className="press flex h-11 items-center justify-center rounded-full border-2 border-ink text-[14.5px] font-semibold text-ink hover:bg-gilt-wash"
                >
                  Open your studies
                </Link>
              ) : p.featured ? (
                <GiltLink to={to} className="w-full">
                  {p.cta} <ArrowRight size={15} />
                </GiltLink>
              ) : (
                <Link
                  to={to}
                  className="press flex h-11 items-center justify-center rounded-full border-2 border-ink text-[14.5px] font-semibold text-ink hover:bg-gilt-wash"
                >
                  {p.cta}
                </Link>
              )}
              <p className={clsx('mt-2.5 text-center text-[12.5px]', p.featured ? 'text-brand-200' : 'text-muted')}>
                {hasAccount && p.trial ? 'Secure checkout by Stripe. Cancel anytime.' : p.trial ? 'No card needed. Cancel anytime.' : p.id === 'free' ? 'No card, no time limit.' : 'Reply within one working day.'}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
