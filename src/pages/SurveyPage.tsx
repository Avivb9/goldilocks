import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FeatureQuestions, NO_PICKS, type Picks } from '../components/FeatureQuestions';
import { LogoMark } from '../components/Logo';
import { QKEYS, surveyLength } from '../components/SurveyPreview';
import { Button, FieldError, Input } from '../components/ui';
import { SAMPLE_COMPANY } from '../data/seed';
import { currencySymbol, uid } from '../logic/format';
import { parseMoney } from '../logic/parseMoney';
import { projectHref } from '../logic/project';
import { SEGMENT_SIZE, SEGMENTS, type Segment } from '../logic/types';
import { useStore } from '../store/useStore';
import { fetchSurvey, submitAnswer, type PublicSurvey } from '../lib/surveys';

const SIZES: { label: string; seg: Segment }[] = SEGMENTS.map((seg) => ({ seg, label: SEGMENT_SIZE[seg] }));

function Shell({ children, brand = 'Pricing survey' }: { children: React.ReactNode; brand?: string }) {
  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand-800 text-[13px] font-bold text-white">{brand.charAt(0).toUpperCase()}</span>
          <span className="text-[14px] font-semibold text-ink">{brand}</span>
        </div>
        {children}
        <div className="mt-8 flex items-center justify-center gap-2 text-[12px] text-faint">
          <LogoMark size={16} /> Survey powered by Goldilocks
        </div>
      </div>
    </div>
  );
}

export function SurveyPage() {
  const { slug } = useParams();
  const local = useStore((s) => s.studies.find((x) => x.slug === slug && !x.live));
  const addResponses = useStore((s) => s.addResponses);
  const [remote, setRemote] = useState<PublicSurvey | null | undefined>(undefined);
  const [size, setSize] = useState<Segment | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [picks, setPicks] = useState<Picks>(NO_PICKS);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!slug) return;
    setLoadFailed(false);
    setRemote(undefined);
    fetchSurvey(slug)
      .then(setRemote)
      .catch(() => {
        // A lost connection is not a bad link, and people give up if we say it is.
        setLoadFailed(true);
        setRemote(null);
      });
  }, [slug, attempt]);

  // Published surveys come from the cloud; the sample studies answer locally.
  const study = remote
    ? { id: '', product: remote.product, currency: remote.currency, billing: remote.billing, questions: remote.questions, status: remote.status, about: remote.about, features: remote.features }
    : local && { ...local, features: local.asks };
  const brand = remote ? remote.brand : local ? (local.sample ? SAMPLE_COMPANY : 'Pricing survey') : undefined;

  useEffect(() => {
    document.title = brand && brand !== 'Pricing survey' ? `Pricing survey | ${brand}` : 'Pricing survey';
  }, [brand]);

  if (remote === undefined && !local) {
    return (
      <Shell>
        <p className="flex items-center justify-center gap-2 py-16 text-[14px] text-muted">
          <Loader2 size={16} className="animate-spin" /> Loading survey…
        </p>
      </Shell>
    );
  }

  if (!study) {
    return (
      <Shell brand={brand}>
        <div className="rounded-[10px] border border-line bg-surface p-8 text-center">
          {loadFailed ? (
            <>
              <h1 className="text-[18px] font-semibold">The survey didn’t load</h1>
              <p className="mt-1 mb-5 text-[14px] text-muted">The link may be fine. Check your connection and try again.</p>
              <Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            </>
          ) : (
            <>
              <h1 className="text-[18px] font-semibold">This survey link isn’t valid</h1>
              <p className="mt-1 text-[14px] text-muted">Check the link you were sent, or ask the sender for a new one.</p>
            </>
          )}
        </div>
      </Shell>
    );
  }
  const sym = currencySymbol(study.currency);
  const product = study.product;

  if (study.status !== 'fielding' && !done) {
    return (
      <Shell brand={brand}>
        <div className="rounded-[10px] border border-line bg-surface p-8 text-center">
          <Lock className="mx-auto text-muted" size={22} />
          <h1 className="mt-3 text-[18px] font-semibold">This survey is {study.status === 'draft' ? 'not open yet' : 'closed'}</h1>
          <p className="mt-1 text-[14px] text-muted">Thanks for your interest. {study.status === 'draft' ? 'It will open soon.' : "We have all the answers we need."}</p>
          {!remote && (
            <Link to={projectHref(local!.id)} className="mt-5 inline-block text-[15px] font-semibold text-pine underline underline-offset-4">
              Your survey? Open the project
            </Link>
          )}
        </div>
      </Shell>
    );
  }

  // Buyers write prices their own way: "1,200", "$25", "39,90".
  const nums = QKEYS.map((k) => parseMoney(vals[k]) ?? NaN);
  const errs: Record<string, string> = {};
  QKEYS.forEach((k, i) => {
    if (!vals[k]?.trim()) errs[k] = 'Please enter a price.';
    else if (Number.isNaN(nums[i])) errs[k] = 'Please enter a number, like 25.';
    else if (!(nums[i] > 0)) errs[k] = 'Enter a price above zero.';
    else if (i > 0 && nums[i - 1] > 0 && nums[i] <= nums[i - 1]) errs[k] = `Should be higher than your answer to question ${i}.`;
  });
  if (!size) errs.size = 'Choose your company size.';

  const submit = async () => {
    setTouched(true);
    if (Object.keys(errs).length) {
      const first = errs.size ? 'size-smb' : QKEYS.find((k) => errs[k]);
      if (first) document.getElementById(first)?.focus();
      return;
    }
    const answer = { segment: size!, tooCheap: nums[0], cheap: nums[1], expensive: nums[2], tooExpensive: nums[3], ...(study.features?.length ? picks : {}) };
    if (remote && slug) {
      setSending(true);
      setSendErr(null);
      try {
        const ok = await submitAnswer(slug, answer);
        if (!ok) {
          setRemote({ ...remote, status: 'completed' });
          return;
        }
        setDone(true);
      } catch {
        setSendErr('Your answers could not be sent. Check your connection and try again.');
      } finally {
        setSending(false);
      }
      return;
    }
    // A sample survey is only for looking: its project holds simulated answers.
    if (!local!.sample) addResponses(local!.id, [{ id: `${local!.id}-${uid('w')}`, ...answer, submittedAt: new Date().toISOString(), source: 'link' }]);
    setDone(true);
  };

  if (done) {
    return (
      <Shell brand={brand}>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-[10px] border border-line bg-surface p-8 text-center">
          <CheckCircle2 className="mx-auto text-brand-600" size={30} />
          <h1 ref={(el) => el?.focus()} tabIndex={-1} className="mt-3 font-display text-[24px] outline-none">
            Thank you
          </h1>
          <p className="mt-1 text-[14px] text-muted">{!remote && local?.sample ? "This is a sample survey, so your answers weren't saved." : `Your answers were recorded. They help us price ${product} fairly.`}</p>
          {!remote && (
            <Link to={projectHref(local!.id, 'ask')} className="mt-5 inline-block text-[15px] font-semibold text-pine underline underline-offset-4">
              {local!.sample ? 'Back to the example' : 'Your survey? See the answer arrive'}
            </Link>
          )}
        </motion.div>
      </Shell>
    );
  }

  return (
    <Shell brand={brand}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="rounded-[10px] border border-line bg-surface p-5 sm:p-8"
      >
        {!remote && local?.sample && <p className="mb-4 rounded-[10px] bg-sunken px-3 py-2 text-[14px] text-ink-2">This is a sample survey. Your answers won’t be saved.</p>}
        <h1 className="font-display text-[30px] leading-[1.1] tracking-[-0.02em]">What would you pay for {product}?</h1>
        {study.about && <p className="mt-3 text-[16px] leading-relaxed text-ink">{study.about}</p>}
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
          {surveyLength(study.features)} There are no right answers. Prices are {study.billing === 'monthly' ? 'per month' : 'per year'} in {study.currency}.
        </p>

        <div className="mt-6">
          <div id="size-label" className="mb-2 text-[15px] font-medium">How large is your company?</div>
          <div role="group" aria-labelledby="size-label" className="grid gap-2 sm:grid-cols-3">
            {SIZES.map((s) => (
              <button
                key={s.seg}
                type="button"
                id={`size-${s.seg}`}
                aria-describedby={touched && errs.size ? 'size-error' : undefined}
                aria-pressed={size === s.seg}
                onClick={() => setSize(s.seg)}
                className={`min-h-12 rounded-[10px] border px-3 py-2 text-[15px] leading-tight transition-colors sm:text-[14px] ${size === s.seg ? 'border-pine bg-brand-100 font-semibold text-brand-900' : 'border-line-strong hover:border-brand-400'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <FieldError id="size-error">{touched ? errs.size : undefined}</FieldError>
        </div>

        <div className="mt-6 space-y-5">
          {QKEYS.map((k, i) => (
            <div key={k}>
              <label htmlFor={k} className="mb-1.5 block text-[15px] leading-snug text-pretty text-ink">
                <span className="mr-1 text-faint">{i + 1}.</span>
                {study.questions[k].replace(/\{product\}/g, product)}
              </label>
              <Input
                id={k}
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint={i < 3 ? 'next' : 'send'}
                className="h-12"
                prefix={sym}
                suffix={study.billing === 'monthly' ? '/ month' : '/ year'}
                value={vals[k] ?? ''}
                invalid={touched && !!errs[k]}
                aria-describedby={touched && errs[k] ? `${k}-error` : undefined}
                onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
                onKeyDown={(e) => {
                  // Enter goes to the next price. On the last one it sends the form.
                  if (e.key !== 'Enter' || i === 3) return;
                  e.preventDefault();
                  document.getElementById(QKEYS[i + 1])?.focus();
                }}
              />
              <FieldError id={`${k}-error`}>{touched ? errs[k] : undefined}</FieldError>
            </div>
          ))}
        </div>
        {!!study.features?.length && (
          <div className="mt-7">
            <FeatureQuestions features={study.features} picks={picks} onChange={setPicks} idPrefix="features" />
          </div>
        )}
        {sendErr && (
          <p role="alert" className="mt-6 rounded-[10px] bg-dear-wash px-3 py-2.5 text-[13px] text-dear-deep">
            {sendErr}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="mt-7 w-full" disabled={sending}>
          {sending ? 'Sending…' : 'Submit answers'}
        </Button>
      </form>
    </Shell>
  );
}
