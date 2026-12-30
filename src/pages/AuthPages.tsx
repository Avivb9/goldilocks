import clsx from 'clsx';
import { ArrowRight, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { planName, PROJECT_ANSWERS } from '../data/pricing';
import { refreshAccount, sendReset, setPassword, signIn, useCloud } from '../lib/cloud';
import { paymentArrived, paymentSent, refreshPayments, usePayments } from '../lib/payments';
import { problemText } from '../lib/problem';
import { rememberReturn, safePath, takeReturn } from '../lib/returnTo';
import { shortDate } from '../logic/format';
import { projectHref } from '../logic/project';
import { subscribed } from '../logic/unlock';
import { useStore } from '../store/useStore';

function Aside({ title, text }: { title: string; text: string }) {
  return (
    <>
      <p className="font-display text-[44px] leading-[1.02] tracking-[-0.02em]">{title}</p>
      <p className="mt-4 text-[16px] leading-relaxed text-ink-2">{text}</p>
    </>
  );
}

export function AuthShell({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Goldilocks`;
  }, [title]);
  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hidden flex-col border-r border-line bg-canvas px-12 py-10 text-ink lg:flex">
        <Link to="/" aria-label="Goldilocks home">
          <Logo />
        </Link>
        <div className="my-auto max-w-[40ch]">
          {aside ?? <Aside title="Pick up where you left off." text="Your projects follow your account to any browser." />}
        </div>
      </aside>
      <main className="flex items-center px-6 py-12 md:px-16">
        <div className="w-full max-w-[420px]">
          <Link to="/" className="mb-10 inline-block lg:hidden" aria-label="Goldilocks home">
            <Logo />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}

export const inputCls = (bad = false) =>
  clsx(
    'mt-1.5 h-11 w-full rounded-[10px] border bg-surface px-3 text-[15px] outline-none focus:border-brand-600 focus:ring-3 focus:ring-brand-600/15',
    bad ? 'border-dear' : 'border-line-strong',
  );

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="press mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-pine text-[15.5px] font-semibold text-white hover:bg-pine-deep disabled:opacity-70"
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p role="alert" className="mt-4 rounded-[10px] bg-dear-wash px-3 py-2.5 text-[13.5px] text-dear-deep">
      {msg}
    </p>
  );
}

export function SignInPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const wanted = params.get('next');
  const next = safePath(wanted);
  const session = useCloud((s) => s.session);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'reset' | 'sent'>('signin');

  useEffect(() => {
    if (!session || mode !== 'signin') return;
    takeReturn();
    // Someone who confirmed an email in another browser has no account yet: open it first.
    let gone = false;
    void refreshAccount()
      .catch(() => null)
      .then((account) => {
        if (gone) return;
        if (!account && useCloud.getState().needsProfile) {
          rememberReturn(next);
          nav('/start', { replace: true });
        } else nav(next, { replace: true });
      });
    return () => {
      gone = true;
    };
  }, [session, mode, nav, next]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!email.includes('@')) return setErr('Enter the email you signed up with.');
    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendReset(email);
        setMode('sent');
      } else {
        if (!pw) throw new Error('Enter your password.');
        await signIn(email, pw);
      }
    } catch (x) {
      setErr(problemText(x, 'That did not work. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'sent') {
    return (
      <AuthShell title="Check your email">
        <MailCheck className="text-pine" size={28} aria-hidden />
        <h1 className="mt-3 font-display text-[32px] leading-tight text-ink">Check your email</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">If {email} has an account, a link to set a new password is on its way.</p>
        <button onClick={() => setMode('signin')} className="mt-6 text-[14px] font-semibold text-brand-800 underline underline-offset-2">
          Back to sign in
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={mode === 'reset' ? 'Reset your password' : 'Sign in'}>
      <h1 className="font-display text-[32px] leading-tight text-ink">{mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h1>
      <p className="mt-2 text-[14.5px] text-muted">{mode === 'reset' ? 'We’ll email you a link to choose a new one.' : next.startsWith('/join/') ? 'Sign in to open the project you were invited to.' : 'Sign in to your projects.'}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <div>
          <label htmlFor="si-email" className="text-[13.5px] font-semibold text-ink">Email</label>
          <input id="si-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls()} />
        </div>
        {mode === 'signin' && (
          <div className="relative">
            <label htmlFor="si-pw" className="text-[13.5px] font-semibold text-ink">Password</label>
            <input id="si-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls()} />
            {/* After the field, so Tab goes from the email straight to the password. */}
            <button type="button" onClick={() => setMode('reset')} className="absolute top-0.5 right-0 text-[13px] text-brand-800 underline underline-offset-2">
              Forgot it?
            </button>
          </div>
        )}
        <FormError msg={err} />
        <SubmitButton busy={busy}>
          {mode === 'reset' ? 'Send reset link' : 'Sign in'} <ArrowRight size={16} />
        </SubmitButton>
      </form>
      <p className="mt-5 text-center text-[13.5px] text-muted">
        {mode === 'reset' ? (
          <button onClick={() => setMode('signin')} className="font-semibold text-brand-800 underline underline-offset-2">Back to sign in</button>
        ) : (
          <>
            New here?{' '}
            <Link
              to="/start?plan=free"
              onClick={() => wanted && rememberReturn(wanted)}
              className="font-semibold text-brand-800 underline underline-offset-2"
            >
              Create a free account
            </Link>
          </>
        )}
      </p>
    </AuthShell>
  );
}

/** Landing point for email confirmation and password-reset links. */
export function AuthCallbackPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const reset = params.get('reset') === '1';
  const { session, account, needsProfile, ready } = useCloud();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(params.get('error_description'));
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), 6000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (reset || !ready || !session) return;
    if (account) {
      const saved = takeReturn();
      nav(safePath(params.get('next'), saved), { replace: true });
    }
    else if (needsProfile) nav('/start', { replace: true });
  }, [reset, ready, session, account, needsProfile, nav, params]);

  if (reset && session) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setErr(null);
      if (pw.length < 8) return setErr('Use at least 8 characters.');
      setBusy(true);
      try {
        await setPassword(pw);
        nav('/projects', { replace: true });
      } catch (x) {
        setErr(problemText(x, 'The password was not saved. Check your connection and try again.'));
      } finally {
        setBusy(false);
      }
    };
    return (
      <AuthShell title="Choose a new password">
        <h1 className="font-display text-[32px] leading-tight text-ink">Choose a new password</h1>
        <form onSubmit={submit} noValidate className="mt-8">
          <label htmlFor="np" className="text-[13.5px] font-semibold text-ink">New password</label>
          <input id="np" type="password" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls()} />
          <FormError msg={err} />
          <SubmitButton busy={busy}>Save and continue</SubmitButton>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Signing you in">
      {err || (waited && !session) ? (
        <>
          <h1 className="font-display text-[30px] leading-tight text-ink">That link didn’t work</h1>
          <p className="mt-2 text-[15px] text-ink-2">{err ?? 'It may have expired or been opened in a different browser.'}</p>
          <Link to="/signin" className="mt-6 inline-block font-semibold text-brand-800 underline underline-offset-2">Go to sign in</Link>
        </>
      ) : (
        <h1 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Signing you in…
        </h1>
      )}
    </AuthShell>
  );
}

/** Asks again every moment and a half, because Stripe tells our server about a payment a little after the person is back. */
function useWaitFor(done: boolean, ask: () => Promise<unknown>): { gaveUp: boolean } {
  const ready = useCloud((s) => s.ready);
  const [tries, setTries] = useState(0);
  const gaveUp = tries > 12;
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => {
    if (!ready || done) return;
    // After giving up it still asks, only less often, so a late answer shows by itself.
    const t = window.setTimeout(() => {
      void latest.current().finally(() => setTries((n) => n + 1));
    }, gaveUp ? 10_000 : 1500);
    return () => window.clearTimeout(t);
  }, [ready, done, gaveUp, tries]);
  return { gaveUp };
}

const doneButton = 'press mt-7 inline-flex h-12 items-center gap-2 rounded-[10px] bg-pine px-5 text-[15px] font-semibold text-white hover:bg-pine-deep';

function Waiting({ what }: { what: string }) {
  return (
    <div role="status">
      <h1 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
        <Loader2 size={16} className="animate-spin" aria-hidden /> {what}
      </h1>
      <p className="mt-2 text-[15px] text-ink-2">This usually takes a few seconds.</p>
    </div>
  );
}

function StillWaiting({ to, label }: { to: string; label: string }) {
  return (
    <>
      <h1 className="font-display text-[30px] leading-tight text-ink">Your payment has not reached us yet</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
        It can take a few minutes, and this page keeps checking. Don’t pay again. If nothing has changed in 10 minutes, write to{' '}
        <a href="mailto:hello@avivbraun.com?subject=Goldilocks%20payment" className="font-semibold text-pine underline underline-offset-4">
          hello@avivbraun.com
        </a>{' '}
        with the email address you paid with.
      </p>
      <Link to={to} className={doneButton}>
        {label} <ArrowRight size={16} aria-hidden />
      </Link>
    </>
  );
}

/** Stripe sends people here after they paid: for one project, or for the Team plan. */
export function BillingDonePage() {
  const [params] = useSearchParams();
  const project = params.get('project');
  return project ? <ProjectPaid id={project} /> : <PlanPaid />;
}

function ProjectPaid({ id }: { id: string }) {
  const paid = usePayments((s) => s.paid.includes(id));
  const study = useStore((s) => s.studies.find((x) => x.id === id));
  const { gaveUp } = useWaitFor(paid, refreshPayments);
  useEffect(() => (paid ? paymentArrived(id) : paymentSent(id)), [paid, id]);
  const to = projectHref(id, 'recommendation');
  return (
    <AuthShell title={paid ? 'Your project is paid for' : 'Checking your payment'} aside={<Aside title="One payment, one project." text="It stays open on every plan, and nothing renews." />}>
      {paid ? (
        <>
          <CheckCircle2 className="text-pine" size={30} aria-hidden />
          <h1 className="mt-3 font-display text-[32px] leading-tight text-ink">The full recommendation is open</h1>
          <p className="mt-2 text-[15.5px] leading-relaxed text-ink-2">
            Thank you. {study ? <strong className="font-semibold text-ink">{study.name}</strong> : 'Your project'} now shows what could go wrong, how to test the price and where every number comes from. It can also collect up to {PROJECT_ANSWERS} answers.
          </p>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted">Stripe sends a receipt to your email address. Nothing renews.</p>
          <Link to={to} className={doneButton}>
            Open the recommendation <ArrowRight size={16} aria-hidden />
          </Link>
        </>
      ) : gaveUp ? (
        <StillWaiting to={to} label="Back to the project" />
      ) : (
        <Waiting what="Checking your payment…" />
      )}
    </AuthShell>
  );
}

function PlanPaid() {
  const account = useCloud((s) => s.account);
  const settled = subscribed(account);
  const { gaveUp } = useWaitFor(settled, refreshAccount);
  useEffect(() => (settled ? paymentArrived('team') : paymentSent('team')), [settled]);
  const later = settled && account?.status === 'trialing' && account.trialEndsAt ? shortDate(account.trialEndsAt) : null;
  return (
    <AuthShell title={settled ? 'You’re on Team' : 'Checking your plan'} aside={<Aside title="Every project, the whole page." text="Invite the people you decide with. They pay nothing extra." />}>
      {settled ? (
        <>
          <CheckCircle2 className="text-pine" size={30} aria-hidden />
          <h1 className="mt-3 font-display text-[32px] leading-tight text-ink">You’re on {planName(account?.plan)}</h1>
          <p className="mt-2 text-[15.5px] leading-relaxed text-ink-2">
            {later ? `Your free trial runs until ${later}. The first payment comes after that.` : 'Thank you. Every project now has the full recommendation.'} Invoices and cancelling are under Settings, Billing.
          </p>
          <Link to="/projects" className={doneButton}>
            Back to your projects <ArrowRight size={16} aria-hidden />
          </Link>
        </>
      ) : gaveUp ? (
        <StillWaiting to="/settings/billing" label="Open billing" />
      ) : (
        <Waiting what="Checking your plan…" />
      )}
    </AuthShell>
  );
}
