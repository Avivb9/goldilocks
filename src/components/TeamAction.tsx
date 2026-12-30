import clsx from 'clsx';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { teamPrice, TRIAL_DAYS, YEARLY_SAVING, type Billing } from '../data/pricing';
import { openPortal, useCloud } from '../lib/cloud';
import { payForTeam, startTeamTrial, useOnItsWay, useTeamStep } from '../lib/payments';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { shortDate } from '../logic/format';
import { useStore } from '../store/useStore';
import { Button } from './ui';

/** Why something did not open. Says first that no money moved. */
const NOT_CHARGED = 'The payment page did not open, and you have not been charged. Try again in a minute.';

/** Monthly or yearly, with the price of each. */
function Period({ value, onChange }: { value: Billing; onChange: (b: Billing) => void }) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="sr-only">How often you pay</legend>
      {(['monthly', 'annual'] as const).map((b) => (
        <label
          key={b}
          className={clsx(
            'cursor-pointer rounded-[10px] border px-3 py-2 text-[14px] leading-snug has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pine',
            value === b ? 'border-pine bg-brand-100 text-brand-900' : 'border-line-strong text-ink-2 hover:border-ink',
          )}
        >
          <input type="radio" name="team-period" className="sr-only" checked={value === b} onChange={() => onChange(b)} />
          <span className="block font-semibold">{b === 'annual' ? 'Yearly' : 'Monthly'}</span>
          <span className="block text-[13px]">
            {teamPrice(b)}
            {b === 'annual' && `, ${YEARLY_SAVING}% less`}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * The next step someone can take with the Team plan: sign up, try it, buy it or manage it. Wherever Team is
 * offered it is this control, so it never offers something that would fail.
 */
export function TeamAction({ primary, returnTo, className }: { primary?: boolean; /** Where someone lands after signing up. */ returnTo?: string; className?: string }) {
  const step = useTeamStep();
  const waiting = useOnItsWay('team');
  const account = useCloud((s) => s.account);
  const toast = useStore((s) => s.toast);
  const [billing, setBilling] = useState<Billing>('monthly');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const trialEnds = account?.status === 'trialing' && !account.trialExpired && account.trialEndsAt ? shortDate(account.trialEndsAt) : null;

  const run = (what: () => Promise<unknown>, otherwise: string) => async () => {
    setBusy(true);
    setProblem(null);
    try {
      await what();
    } catch (e) {
      setProblem(problemText(e, otherwise));
      setBusy(false);
    }
  };
  const tryIt = async () => {
    const a = await startTeamTrial();
    toast(`Your Team trial runs until ${shortDate(a.trialEndsAt ?? '')}.`);
    setBusy(false);
  };

  const look = { variant: primary ? ('primary' as const) : ('secondary' as const), size: 'lg' as const, className: 'w-full' };
  let action: ReactNode;
  let note: string | null = null;
  if (step === 'signUp') {
    action = (
      <Link
        to="/start?plan=team"
        onClick={() => returnTo && rememberReturn(returnTo)}
        className={clsx('press flex h-11 items-center justify-center rounded-[10px] text-[15px] font-semibold', primary ? 'bg-pine text-white hover:bg-pine-deep' : 'border border-line-strong bg-surface text-ink hover:border-ink')}
      >
        Try Team free for {TRIAL_DAYS} days
      </Link>
    );
    note = 'No card needed.';
  } else if (step === 'tryIt') {
    action = (
      <Button {...look} loading={busy} onClick={run(tryIt, 'The trial did not start. Check your connection and try again.')}>
        Try Team free for {TRIAL_DAYS} days
      </Button>
    );
    note = 'No card needed.';
  } else if (step === 'manage') {
    action = (
      <Button {...look} loading={busy} onClick={run(openPortal, 'Your billing page did not open. Try again in a minute.')}>
        Manage your plan
      </Button>
    );
    note = 'Opens your billing page, run by Stripe.';
  } else if (step === 'buy' && waiting) {
    note = 'Your payment is on its way. We are waiting for Stripe to confirm it, and then Team starts by itself. Don’t pay again.';
  } else if (step === 'buy') {
    action = (
      <div className="space-y-3">
        <Period value={billing} onChange={setBilling} />
        <Button {...look} loading={busy} onClick={run(() => payForTeam(billing), NOT_CHARGED)}>
          Choose Team
        </Button>
      </div>
    );
    note = trialEnds ? `Your trial runs until ${trialEnds} first. You pay after that.` : 'You pay on Stripe’s page. Cancel at any time.';
  } else {
    note = step === 'onTrial' && trialEnds ? `You are on the Team trial until ${trialEnds}. The plan can’t be bought yet.` : 'Team can’t be bought yet. Until it can, Free includes the full recommendation.';
  }
  return (
    <div className={className}>
      {action}
      {problem ? (
        <p role="alert" className="mt-2 text-[14px] leading-snug text-dear-deep">
          {problem}
        </p>
      ) : (
        <p className={clsx('text-[14px] leading-snug text-muted', action && 'mt-2')}>{note}</p>
      )}
    </div>
  );
}
