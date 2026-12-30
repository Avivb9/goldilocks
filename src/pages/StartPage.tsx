import { ArrowRight, MailCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { planName, PROJECT_PRICE, teamPrice, TRIAL_DAYS } from '../data/pricing';
import { signUp, startAccount, useCloud } from '../lib/cloud';
import { problemText } from '../lib/problem';
import { peekReturn, takeReturn } from '../lib/returnTo';
import { useOnboarding } from '../store/onboarding';
import { FormError, inputCls, SubmitButton } from './AuthPages';

const NO_PROFILE = { name: '', company: '', role: '', meta: {} };

export function StartPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isTrial = params.get('plan') === 'team';
  const plan = isTrial ? 'team' : 'free';
  // Someone sent here from "Create my survey" has a survey waiting, and should hear that it is safe.
  const [launching] = useState(() => peekReturn().includes('launch=1'));
  const [joining] = useState(() => peekReturn().startsWith('/join/'));
  const [paying] = useState(() => peekReturn().includes('pay=1'));
  const setSignup = useOnboarding((s) => s.setSignup);
  const [touched, setTouched] = useState({ email: false, pw: false });
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { session, account, needsProfile } = useCloud();
  // Back to what they were doing before signing up. Runs once: signing up also fires the effect below.
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    navigate(takeReturn(), { replace: true });
  }, [navigate]);
  // Signed in already (e.g. after confirming the email on this device): skip ahead.
  useEffect(() => {
    if (session && account && !busy) leave();
  }, [session, account, busy, leave]);

  /** Signed in, but the account was never opened. There is nothing to fill in, so open it. */
  const opening = !!session && needsProfile;
  const open = useCallback(async () => {
    setBusy(true);
    setErr(null);
    try {
      await startAccount(plan, NO_PROFILE);
      leave();
    } catch (x) {
      setErr(problemText(x, 'Your account could not be opened. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  }, [plan, leave]);
  const tried = useRef(false);
  useEffect(() => {
    if (!opening || tried.current) return;
    tried.current = true;
    void open();
  }, [opening, open]);

  useEffect(() => {
    document.title = isTrial ? 'Start your Team trial | Goldilocks' : 'Create a free account | Goldilocks';
  }, [isTrial]);

  const emailBad = !/^\S+@\S+\.\S+$/.test(email.trim());
  const pwBad = pw.length < 8;
  const emailError = touched.email && emailBad ? 'Enter your email. We send a confirmation link there.' : '';
  const pwError = touched.pw && pwBad ? 'Use at least 8 characters.' : '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, pw: true });
    setErr(null);
    if (emailBad || pwBad) {
      document.getElementById(emailBad ? 'email' : 'pw')?.focus();
      return;
    }
    setBusy(true);
    try {
      const { needsConfirmation } = await signUp({ email: email.trim(), password: pw, plan, profile: NO_PROFILE });
      setSignup({ name: '', company: '', role: '', goal: '', plan, startedAt: new Date().toISOString() });
      if (needsConfirmation) {
        setSentTo(email.trim());
        return;
      }
      leave();
    } catch (x) {
      setErr(problemText(x, 'Your account could not be created. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="flex flex-col border-b border-line bg-canvas px-6 py-6 text-ink md:px-12 md:py-10 lg:border-r lg:border-b-0">
        <Link to="/" aria-label="Goldilocks home" className="self-start">
          <Logo />
        </Link>
        <div className="my-auto py-7 lg:py-12">
          <h1 className="max-w-[14ch] font-display text-[clamp(34px,4.6vw,64px)] leading-[1] tracking-[-0.03em]">{launching ? 'Your survey is ready to send.' : joining ? 'Your project is waiting.' : paying ? 'First, keep your project.' : 'Find the price buyers accept.'}</h1>
          <p className="mt-4 max-w-[42ch] text-[16px] leading-relaxed text-ink-2">
            {launching
              ? 'Create a free account and you get the link. Your questions are saved in this browser until then.'
              : joining
                ? 'Create a free account and the project you were invited to opens.'
              : paying
                ? `Create a free account and your project is saved to it. Then you pay $${PROJECT_PRICE}, once, and the rest of the recommendation opens.`
              : isTrial
                ? `${TRIAL_DAYS} days of Team, free. After that it is ${teamPrice('monthly')} if you choose to keep it. If not, you carry on with Free.`
                : 'Your projects are saved to your account, so you can open them in any browser.'}
          </p>
          <p className="mt-6 flex max-w-[42ch] items-baseline justify-between gap-4 border-t border-line-strong pt-4 text-[15px]">
            <span>
              <span className="text-ink-2">Plan: </span>
              <strong className="font-semibold">
                {planName(plan)}
                {isTrial ? ' trial' : ''}
              </strong>
            </span>
            <Link to="/pricing" className="text-ink-2 underline underline-offset-4 hover:text-ink">
              Compare plans
            </Link>
          </p>
        </div>
      </aside>

      <main className="flex items-start px-6 py-10 md:px-16 lg:items-center lg:py-12">
        {sentTo ? (
          <div className="w-full max-w-[420px]" role="status">
            <MailCheck className="text-pine" size={30} aria-hidden />
            <h2 className="mt-3 font-display text-[32px] leading-tight text-ink">Confirm your email</h2>
            <p className="mt-2 text-[16px] leading-relaxed text-ink-2">
              We sent a link to <strong className="text-ink">{sentTo}</strong>. Open it in this browser{launching ? ' and your survey link is created straight away.' : joining ? ' and your invite opens.' : paying ? ' and you are back at your recommendation.' : ' and you are in.'}
            </p>
            <p className="mt-6 text-[14.5px] text-muted">
              Nothing after a few minutes? Check spam, or{' '}
              <button type="button" onClick={() => setSentTo(null)} className="font-semibold text-pine underline underline-offset-4">
                use a different email
              </button>
              .
            </p>
          </div>
        ) : opening ? (
          <div className="w-full max-w-[420px]" role="status">
            <h2 className="font-display text-[30px] leading-tight text-ink">{err ? 'Your account did not open' : 'Opening your account'}</h2>
            {err ? (
              <>
                <FormError msg={err} />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void open();
                  }}
                >
                  <SubmitButton busy={busy}>Try again</SubmitButton>
                </form>
              </>
            ) : (
              <p className="mt-2 text-[16px] text-ink-2">This takes a few seconds.</p>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="w-full max-w-[420px]" noValidate>
            <h2 className="font-display text-[30px] leading-tight text-ink">Create your account</h2>
            <p className="mt-2 text-[15px] text-muted">{paying ? 'The account is free. Paying is the next step.' : isTrial ? 'No card needed.' : 'Free, no card needed.'}</p>
            <div className="mt-7 space-y-5">
              <div>
                <label htmlFor="email" className="text-[14px] font-semibold text-ink">
                  Email
                </label>
                <input
                  id="email"
                  autoFocus
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => email && setTouched((t) => ({ ...t, email: true }))}
                  autoComplete="email"
                  aria-invalid={!!emailError}
                  aria-describedby={emailError ? 'email-err' : undefined}
                  className={inputCls(!!emailError)}
                />
                {emailError && (
                  <p id="email-err" className="mt-1.5 text-[14px] text-dear-deep">
                    {emailError}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="pw" className="text-[14px] font-semibold text-ink">
                  Password
                </label>
                <input
                  id="pw"
                  type="password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  onBlur={() => pw && setTouched((t) => ({ ...t, pw: true }))}
                  autoComplete="new-password"
                  aria-invalid={!!pwError}
                  aria-describedby="pw-hint"
                  className={inputCls(!!pwError)}
                />
                <p id="pw-hint" className={`mt-1.5 text-[14px] ${pwError ? 'text-dear-deep' : 'text-muted'}`}>
                  {pwError || 'At least 8 characters.'}
                </p>
              </div>
            </div>
            <FormError msg={err} />
            {err && /already has an account/.test(err) && (
              <Link to="/signin" className="mt-2 inline-block text-[15px] font-semibold text-pine underline underline-offset-4">
                Sign in instead
              </Link>
            )}
            <SubmitButton busy={busy}>
              {launching ? 'Create account and get my link' : joining ? 'Create account and open the project' : isTrial ? 'Start my Team trial' : 'Create my account'} <ArrowRight size={16} aria-hidden />
            </SubmitButton>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">
              By continuing you agree to the{' '}
              <Link to="/terms" className="underline underline-offset-2">
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </p>
            <p className="mt-5 border-t border-line pt-5 text-[15px] text-ink-2">
              Have an account?{' '}
              <Link to={launching || joining || paying ? `/signin?next=${encodeURIComponent(peekReturn())}` : '/signin'} className="font-semibold text-pine underline underline-offset-4">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
