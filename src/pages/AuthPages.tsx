import clsx from 'clsx';
import { ArrowRight, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { planById } from '../data/pricing';
import { refreshAccount, sendReset, setPassword, signIn, useCloud } from '../lib/cloud';

export function AuthShell({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Goldilocks`;
  }, [title]);
  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hidden flex-col bg-gilt-bright px-12 py-10 text-ink lg:flex">
        <Link to="/" aria-label="Goldilocks home">
          <Logo />
        </Link>
        <div className="my-auto max-w-[40ch]">
          {aside ?? (
            <>
              <p className="font-display text-[44px] font-extrabold leading-[1.02] tracking-[-0.02em]">Pick up where you left off.</p>
              <p className="mt-4 text-[16px] leading-relaxed text-ink-2">Your studies, scenarios and memos follow your account to any browser.</p>
            </>
          )}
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
    'mt-1.5 h-11 w-full rounded-[10px] border bg-surface px-3 text-[15px] outline-none focus:border-ink focus:ring-3 focus:ring-gilt-bright/60',
    bad ? 'border-[#c0392b]' : 'border-line-strong',
  );

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="press mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-hot text-[15.5px] font-semibold text-white shadow-[0_4px_0_#1b1a33] hover:bg-hot-deep disabled:opacity-70"
    >
      {busy ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p role="alert" className="mt-4 rounded-[10px] bg-[#fbeceb] px-3 py-2.5 text-[13.5px] text-[#8f2318]">
      {msg}
    </p>
  );
}

export function SignInPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/studies';
  const session = useCloud((s) => s.session);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'reset' | 'sent'>('signin');

  useEffect(() => {
    if (session && mode === 'signin') nav(next, { replace: true });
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
      setErr(x instanceof Error ? x.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'sent') {
    return (
      <AuthShell title="Check your email">
        <MailCheck className="text-gilt-deep" size={28} aria-hidden />
        <h1 className="mt-3 font-display text-[32px] font-extrabold leading-tight text-ink">Check your email</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">If {email} has an account, a link to set a new password is on its way.</p>
        <button onClick={() => setMode('signin')} className="mt-6 text-[14px] font-semibold text-brand-800 underline underline-offset-2">
          Back to sign in
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={mode === 'reset' ? 'Reset your password' : 'Sign in'}>
      <h1 className="font-display text-[32px] font-extrabold leading-tight text-ink">{mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h1>
      <p className="mt-2 text-[14.5px] text-muted">{mode === 'reset' ? 'We’ll email you a link to choose a new one.' : 'Sign in to your studies.'}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        <div>
          <label htmlFor="si-email" className="text-[13.5px] font-semibold text-ink">Email</label>
          <input id="si-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls()} />
        </div>
        {mode === 'signin' && (
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="si-pw" className="text-[13.5px] font-semibold text-ink">Password</label>
              <button type="button" onClick={() => setMode('reset')} className="text-[13px] text-brand-800 underline underline-offset-2">
                Forgot it?
              </button>
            </div>
            <input id="si-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls()} />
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
            <Link to="/start?plan=team" className="font-semibold text-brand-800 underline underline-offset-2">
              Start a free trial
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
    if (account) nav(params.get('next') || '/studies', { replace: true });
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
        nav('/studies', { replace: true });
      } catch (x) {
        setErr(x instanceof Error ? x.message : 'Could not save the password.');
      } finally {
        setBusy(false);
      }
    };
    return (
      <AuthShell title="Choose a new password">
        <h1 className="font-display text-[32px] font-extrabold leading-tight text-ink">Choose a new password</h1>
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
          <h1 className="font-display text-[30px] font-extrabold leading-tight text-ink">That link didn’t work</h1>
          <p className="mt-2 text-[15px] text-ink-2">{err ?? 'It may have expired or been opened in a different browser.'}</p>
          <Link to="/signin" className="mt-6 inline-block font-semibold text-brand-800 underline underline-offset-2">Go to sign in</Link>
        </>
      ) : (
        <p className="flex items-center gap-2 text-[15px] text-ink-2">
          <Loader2 size={16} className="animate-spin" /> Signing you in…
        </p>
      )}
    </AuthShell>
  );
}

/** Stripe sends people here after checkout; the webhook may land a moment later. */
export function BillingDonePage() {
  const account = useCloud((s) => s.account);
  const ready = useCloud((s) => s.ready);
  const [tries, setTries] = useState(0);
  const settled = account && account.hasBilling && (account.status === 'active' || (account.status === 'trialing' && !account.trialExpired));
  useEffect(() => {
    if (!ready || settled || tries > 10) return;
    const t = window.setTimeout(() => {
      void refreshAccount().finally(() => setTries((n) => n + 1));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [ready, settled, tries]);
  const plan = planById(account?.plan);
  return (
    <AuthShell title="You’re subscribed">
      {settled ? (
        <>
          <CheckCircle2 className="text-brand-700" size={30} aria-hidden />
          <h1 className="mt-3 font-display text-[32px] font-extrabold leading-tight text-ink">You’re on {plan?.name ?? 'your new plan'}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
            {account!.status === 'trialing'
              ? `Your trial carries on until ${new Date(account!.trialEndsAt!).toLocaleDateString()}. The first charge comes after that.`
              : 'Thanks. A receipt is on its way to your inbox.'}
          </p>
          <Link to="/studies" className="press mt-7 inline-flex h-12 items-center gap-2 rounded-[10px] bg-gilt px-5 text-[15px] font-semibold text-brand-950 hover:bg-gilt-bright">
            Back to your studies <ArrowRight size={16} />
          </Link>
        </>
      ) : tries > 10 ? (
        <>
          <h1 className="font-display text-[30px] font-extrabold leading-tight text-ink">Payment received, plan still updating</h1>
          <p className="mt-2 text-[15px] text-ink-2">It can take a minute. Refresh this page, or open billing settings.</p>
          <Link to="/settings/billing" className="mt-6 inline-block font-semibold text-brand-800 underline underline-offset-2">Open billing</Link>
        </>
      ) : (
        <p className="flex items-center gap-2 text-[15px] text-ink-2">
          <Loader2 size={16} className="animate-spin" /> Confirming your subscription…
        </p>
      )}
    </AuthShell>
  );
}
