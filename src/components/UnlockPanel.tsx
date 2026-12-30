import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PROJECT_ANSWERS, PROJECT_PRICE, teamPrice } from '../data/pricing';
import { useCloud } from '../lib/cloud';
import { payForProject, useOnItsWay } from '../lib/payments';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { useSwitchedOn } from '../lib/switchedOn';
import { num } from '../logic/format';
import { projectHref } from '../logic/project';
import type { Recommendation } from '../logic/recommendation';
import type { Study } from '../logic/types';
import { useStore } from '../store/useStore';
import { TeamAction } from './TeamAction';
import { Button } from './ui';

/** Shown in place of a pay button while Stripe confirms a payment, so nobody pays twice. */
export function OnItsWay() {
  return (
    <p role="status" className="max-w-[52ch] rounded-[10px] bg-sunken px-4 py-3 text-[15px] leading-relaxed text-ink-2">
      <strong className="font-semibold text-ink">Your payment is on its way.</strong> We are waiting for Stripe to confirm it, and then this opens by itself. Don’t pay again.
    </p>
  );
}

/** Pays once for one project. Without an account, that comes first. */
export function PayButton({ study, variant = 'primary', label, className, children }: { study: Study; variant?: 'primary' | 'secondary'; /** Says which project, where several buttons look the same. */ label?: string; className?: string; children: string }) {
  const navigate = useNavigate();
  const toast = useStore((s) => s.toast);
  const signedIn = useCloud((s) => !!s.account);
  const waiting = useOnItsWay(study.id);
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    if (!signedIn) {
      rememberReturn(`${projectHref(study.id, 'recommendation')}?pay=1`);
      navigate('/start?plan=free');
      return;
    }
    setBusy(true);
    try {
      await payForProject(study);
    } catch (e) {
      toast(problemText(e, 'The payment page did not open, and you have not been charged. Try again in a minute.'), 'error');
      setBusy(false);
    }
  };
  if (waiting) return <OnItsWay />;
  return (
    <Button variant={variant} size="lg" className={className} loading={busy} aria-label={label} onClick={pay}>
      {children}
    </Button>
  );
}

/** Stands where the rest of the recommendation goes, and says exactly what is in it. */
export function UnlockPanel({ study, r }: { study: Study; r: Recommendation }) {
  const on = useSwitchedOn();
  const signedIn = useCloud((s) => !!s.account);
  // Back from signing up to pay: straight to the button they pressed.
  const [params, setParams] = useSearchParams();
  const cameBack = params.get('pay') === '1';
  const button = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cameBack) return;
    setParams({}, { replace: true });
    const t = window.setTimeout(() => {
      button.current?.scrollIntoView({ block: 'center' });
      button.current?.querySelector('button')?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = useOnItsWay(study.id);
  const risks = r.risks.length;
  const steps = r.test.steps.length;
  const inside: [string, string][] = [
    ['What could go wrong', `${num(risks)} ${risks === 1 ? 'risk' : 'risks'}, with the numbers behind ${risks === 1 ? 'it' : 'them'}.`],
    ['How to test it', `A price test in ${num(steps)} steps, with how many buyers it needs and how long it takes.`],
    ['Where every number comes from', `All ${num(r.facts.length)} numbers on this page: measured, estimated, typed in or assumed.`],
    ['A page to hand over', `${on.sharing ? 'Share it with a link people can comment on, print it' : 'Print it'}, copy it or edit the text.`],
    ['Room for more answers', `This project can collect up to ${num(PROJECT_ANSWERS)}.`],
  ];
  return (
    <section aria-labelledby="unlock" className="@container border-t border-line-strong py-8 no-print">
      <h2 id="unlock" className="max-w-[24ch] font-display text-[clamp(24px,2.4vw,32px)] leading-[1.12] tracking-[-0.02em]">
        {waiting ? 'Your payment is on its way' : `The rest of this page is $${PROJECT_PRICE}, once`}
      </h2>
      <p role="status" className="mt-2 max-w-[58ch] text-[16px] leading-relaxed text-ink-2">
        {waiting ? 'We are waiting for Stripe to confirm it. Don’t pay again. When it arrives, this opens by itself:' : 'The price and the reasons for it stay free. This is what you get on top:'}
      </p>
      <dl className="mt-6 border-b border-line">
        {inside.map(([what, detail]) => (
          <div key={what} className="grid gap-x-8 gap-y-0.5 border-t border-line py-3 @lg:grid-cols-[232px_minmax(0,1fr)]">
            <dt className="text-[16px] font-semibold">{what}</dt>
            <dd className="text-[15.5px] leading-relaxed text-ink-2">{detail}</dd>
          </div>
        ))}
      </dl>
      {!waiting && (
        <div className="mt-7 grid items-start gap-x-10 gap-y-8 @lg:grid-cols-2">
          <div ref={button}>
            <PayButton study={study} className="w-full">{`Open it for $${PROJECT_PRICE}`}</PayButton>
            <p className="mt-2 text-[14px] leading-snug text-muted">
              {signedIn ? 'One payment for this project, on Stripe’s page. It does not renew.' : 'First you create a free account, so the project is saved to it. Then you pay once, on Stripe’s page.'}
            </p>
          </div>
          <div>
            <TeamAction returnTo={projectHref(study.id, 'recommendation')} />
            <p className="mt-2 text-[14px] leading-snug text-muted">Team opens this page in every project, for {teamPrice('monthly')}.</p>
          </div>
        </div>
      )}
    </section>
  );
}
