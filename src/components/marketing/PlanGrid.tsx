import clsx from 'clsx';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { openPortal, startCheckout, useCloud } from '../../lib/cloud';
import { problemText } from '../../lib/problem';
import { useSwitchedOn } from '../../lib/abilities';
import { plansNow, seatPrice, type Billing } from '../../data/pricing';
import { PrimaryLink } from './Site';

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
      setErr(problemText(e, 'Checkout did not open, and you have not been charged. Try again in a minute.'));
      setBusy(false);
    }
  };
  return (
    <>
      <button
        onClick={go}
        disabled={busy}
        className={clsx(
          'press flex h-11 w-full items-center justify-center gap-2 rounded-[10px] text-[14.5px] font-semibold disabled:opacity-70',
          featured ? 'bg-pine text-white hover:bg-pine-deep' : 'border border-line-strong bg-surface text-ink hover:border-ink',
        )}
      >
        {busy && <Loader2 size={15} className="animate-spin" />}
        {current ? 'Manage your plan' : subscribed ? `Switch to ${label}` : `Choose ${label}`}
      </button>
      {err && (
        <p role="alert" className="mt-2 text-center text-[13px] text-dear-deep">
          {err}
        </p>
      )}
    </>
  );
}

export function PlanGrid({ billing }: { billing: Billing }) {
  const hasAccount = useCloud((s) => !!s.account);
  const on = useSwitchedOn();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {plansNow(on).map((p) => {
        const price = seatPrice(p, billing);
        const to = `/start?plan=${p.id}`;
        return (
          <div
            key={p.id}
            className={clsx('flex flex-col rounded-[10px] border bg-surface p-6', p.featured ? 'border-pine' : 'border-line')}
          >
            <div className="flex h-6 items-center justify-between">
              <h3 className="font-display text-[22px] leading-none text-brand-900">{p.name}</h3>
              {p.featured && <span className="rounded-[6px] bg-brand-100 px-2 py-0.5 text-[12px] font-semibold text-pine">Most room</span>}
            </div>
            <div className="mt-5 flex items-baseline gap-2">
              <span className="font-display text-[40px] leading-none tabular text-ink">
                {price === null ? 'Custom' : `$${price}`}
              </span>
              {billing === 'annual' && p.price !== null && p.price > 0 && (
                <span className="text-[18px] line-through tabular text-faint">${p.price}</span>
              )}
            </div>
            <div className="mt-1 text-[13px] text-muted">
              {p.unit}
              {billing === 'annual' && p.price ? ', billed yearly' : ''}
            </div>
            <p className="mt-4 min-h-[3em] text-[14.5px] leading-relaxed text-ink-2">{p.blurb}</p>
            <ul className="mt-5 space-y-2.5 text-[14px]">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check size={15} className="mt-0.5 shrink-0 text-pine" strokeWidth={2.5} aria-hidden />
                  <span className="text-ink-2">{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              {p.id === 'business' ? (
                <a
                  href={SALES_MAIL}
                  className="press flex h-11 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-[14.5px] font-semibold text-ink hover:border-ink"
                >
                  {p.cta}
                </a>
              ) : hasAccount && p.trial ? (
                <BuyButton plan={p.id} billing={billing} featured={p.featured} label={p.name} />
              ) : hasAccount && p.id === 'free' ? (
                <Link
                  to="/projects"
                  className="press flex h-11 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-[14.5px] font-semibold text-ink hover:border-ink"
                >
                  Open your projects
                </Link>
              ) : p.featured ? (
                <PrimaryLink to={to} className="w-full">
                  {p.cta} <ArrowRight size={15} />
                </PrimaryLink>
              ) : (
                <Link
                  to={to}
                  className="press flex h-11 items-center justify-center rounded-[10px] border border-line-strong bg-surface text-[14.5px] font-semibold text-ink hover:border-ink"
                >
                  {p.cta}
                </Link>
              )}
              <p className="mt-2.5 text-center text-[12.5px] text-muted">
                {hasAccount && p.trial ? 'Secure checkout by Stripe. Cancel anytime.' : p.trial ? 'No card needed. Cancel anytime.' : p.id === 'free' ? 'No card, no time limit.' : 'Opens an email.'}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
