import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Eye, Link2, RotateCcw, Rocket, Save, Users, FileUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, FieldError, Input, Label, PageHeader, Select, Slider, Textarea } from '../components/ui';
import { defaultQuestions } from '../data/seed';
import { currencySymbol, num, slugify, uid } from '../logic/format';
import {
  SEGMENT_LABEL,
  SEGMENT_SIZE,
  SEGMENTS,
  type BillingPeriod,
  type Currency,
  type Segment,
  type SegmentMix,
  type Study,
  type SurveyQuestions,
} from '../logic/types';
import { useStore } from '../store/useStore';
import { hasSurvey, ImportCsvModal } from '../components/study';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useAuthor } from '../lib/author';
import { refreshAccount, useCloud } from '../lib/cloud';
import { rememberReturn } from '../lib/returnTo';
import { ACTIVE_STUDY_LIMIT, ANSWER_LIMIT, publishStudy } from '../lib/surveys';

const STEPS = ['Product', 'Audience', 'Survey', 'Launch'] as const;
const QKEYS: (keyof SurveyQuestions)[] = ['tooCheap', 'cheap', 'expensive', 'tooExpensive'];
const QLABEL: Record<keyof SurveyQuestions, string> = {
  tooCheap: 'Too cheap',
  cheap: 'Cheap (a bargain)',
  expensive: 'Expensive (getting pricey)',
  tooExpensive: 'Too expensive',
};

interface Draft {
  name: string;
  product: string;
  description: string;
  currency: Currency;
  billing: BillingPeriod;
  mix: SegmentMix; // percentages 0-100
  target: number;
  questions: SurveyQuestions;
}

function fill(q: string, product: string) {
  return q.replace(/\{product\}/g, product.trim() || 'this product');
}

/** Rewords a question for the other billing period, keeping any edits and fixing "a" and "an". */
function switchPeriod(q: string, to: BillingPeriod): string {
  return to === 'annual'
    ? q.replace(/\ba monthly\b/g, 'an annual').replace(/\bA monthly\b/g, 'An annual').replace(/\bmonthly\b/g, 'annual')
    : q.replace(/\ban annual\b/g, 'a monthly').replace(/\bAn annual\b/g, 'A monthly').replace(/\bannual\b/g, 'monthly');
}

/** Rebalance the other two segments so the mix stays at 100%. */
function rebalance(mix: SegmentMix, seg: Segment, value: number): SegmentMix {
  const others = SEGMENTS.filter((s) => s !== seg);
  const rest = 100 - value;
  const otherTotal = others.reduce((s, k) => s + mix[k], 0);
  const next = { ...mix, [seg]: value } as SegmentMix;
  if (otherTotal === 0) {
    next[others[0]] = Math.round(rest / 2);
    next[others[1]] = rest - next[others[0]];
  } else {
    next[others[0]] = Math.round((mix[others[0]] / otherTotal) * rest);
    next[others[1]] = rest - next[others[0]];
  }
  return next;
}

export function NewStudyPage() {
  const [params] = useSearchParams();
  const draftId = params.get('draft');
  const existing = useStore((s) => s.studies.find((x) => x.id === draftId));
  const defaults = useStore((s) => s.settings.defaults);
  const addStudy = useStore((s) => s.addStudy);
  const updateStudy = useStore((s) => s.updateStudy);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();

  const [step, setStep] = useState(() => Math.max(0, Math.min(3, Math.floor(Number(params.get('step'))) || 0)));
  const [touched, setTouched] = useState(false);
  const [d, setD] = useState<Draft>(() =>
    existing
      ? {
          name: existing.name,
          product: existing.product,
          description: existing.description,
          currency: existing.currency,
          billing: existing.billing,
          mix: {
            smb: Math.round(existing.segmentMix.smb * 100),
            mid: Math.round(existing.segmentMix.mid * 100),
            ent: 100 - Math.round(existing.segmentMix.smb * 100) - Math.round(existing.segmentMix.mid * 100),
          },
          target: existing.targetResponses,
          questions: { ...existing.questions },
        }
      : {
          name: '',
          product: '',
          description: '',
          currency: defaults.currency,
          billing: defaults.billing,
          mix: { smb: 45, mid: 35, ent: 20 },
          target: defaults.targetResponses,
          questions: defaultQuestions(defaults.billing),
        },
  );
  const author = useAuthor();
  const isLive = !!existing && existing.status !== 'draft';
  /** Its answers came from a file, so there is no survey to set up. Only the details can change. */
  const imported = isLive && !hasSurvey(existing);
  /** Changing these after answers arrive would relabel prices people already gave. */
  const priceLocked = isLive && !imported && existing.responses.length > 0;

  useEffect(() => {
    if (draftId && !existing) navigate('/studies/new', { replace: true });
  }, [draftId, existing, navigate]);

  const errors = useMemo(() => {
    const e: Partial<Record<string, string>> = {};
    if (!d.name.trim()) e.name = 'Give the study a name.';
    else if (d.name.trim().length < 3) e.name = 'Use at least 3 characters.';
    if (!d.product.trim()) e.product = 'Name the product or plan people will put a price on.';
    if (!imported && !(d.target >= MIN_ANSWERS && d.target <= MAX_TARGET))
      e.target = `Set a target between ${MIN_ANSWERS} and ${num(MAX_TARGET)} answers.`;
    QKEYS.forEach((k) => {
      if (d.questions[k].trim().length < 12) e[k] = 'Write a complete question.';
    });
    return e;
  }, [d, imported]);

  const stepValid = [!errors.name && !errors.product, !errors.target, QKEYS.every((k) => !errors[k]), true];

  /** Shows what is missing on a step and puts the cursor there. */
  const showErrors = (at: number) => {
    setTouched(true);
    setStep(at);
    const field = [['name', 'product'], ['target'], QKEYS as string[], []][at].find((k) => errors[k]);
    if (field) window.setTimeout(() => document.getElementById(field)?.focus(), 60);
  };

  const next = () => {
    if (!stepValid[step]) return showErrors(step);
    setTouched(false);
    setStep((s) => Math.min(3, s + 1));
  };

  // A new step starts at its top. On a phone the button sits a full screen below it.
  const firstStep = useRef(true);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    document.getElementById('content')?.scrollTo({ top: 0 });
    // The button that was pressed is gone, so keyboard and screen reader users continue from the new step.
    panel.current?.focus({ preventScroll: true });
  }, [step]);

  /** `source` is the study being edited. Leave it out to build a study with an id and link of its own. */
  const toStudy = (status: Study['status'], source: Study | null | undefined = existing): Study => {
    const now = new Date().toISOString();
    const id = source?.id ?? uid('study');
    const mix = { smb: d.mix.smb / 100, mid: d.mix.mid / 100, ent: d.mix.ent / 100 };
    // Reference prices scale with enterprise weight
    const base = 40 + 60 * mix.ent + 25 * mix.mid;
    return {
      id,
      slug: source?.slug ?? `${slugify(d.name)}-${id.slice(-4)}`,
      name: d.name.trim(),
      product: d.product.trim(),
      description: d.description.trim() || `Accepted ${d.billing} price range for ${d.product.trim()}.`,
      currency: d.currency,
      billing: d.billing,
      status,
      sample: source?.sample ?? false,
      owner: source?.owner ?? author,
      createdAt: source?.createdAt ?? now,
      updatedAt: now,
      launchedAt: status === 'fielding' ? (source?.launchedAt ?? now) : source?.launchedAt,
      completedAt: source?.completedAt,
      segmentMix: mix,
      targetResponses: d.target,
      questions: d.questions,
      responses: source?.responses ?? [],
      anchors: source?.anchors ?? { smb: Math.round(base * 0.75), mid: Math.round(base), ent: Math.round(base * 1.45) },
    };
  };

  const saveDraft = () => {
    if (errors.name) return showErrors(0);
    const s = toStudy('draft');
    if (existing) updateStudy(existing.id, s);
    else addStudy(s);
    toast(`Draft "${s.name}" saved`);
    navigate('/studies');
  };

  const account = useCloud((s) => s.account);
  const session = useCloud((s) => s.session);
  const studies = useStore((s) => s.studies);
  const [launching, setLaunching] = useState(false);
  /** Set when the draft is ready but there is no account to publish it from. */
  const [needsAccount, setNeedsAccount] = useState(false);
  const answerLimit = ANSWER_LIMIT[account?.effective ?? 'free'] ?? ANSWER_LIMIT.free;

  /** Saves a study that is already running, closed or imported. The public survey changes first, so the two never differ. */
  const saveLive = async () => {
    if (!existing) return;
    const firstBad = stepValid.findIndex((v) => !v);
    if (firstBad >= 0) return showErrors(firstBad);
    const s = toStudy(existing.status);
    if (existing.live) {
      setLaunching(true);
      try {
        await publishStudy(s, existing.status === 'fielding' ? 'fielding' : 'completed');
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Could not save the survey. Try again.', 'error');
        return;
      } finally {
        setLaunching(false);
      }
    }
    updateStudy(existing.id, s);
    toast('Changes saved');
    navigate(existing.status === 'fielding' ? `/studies/${s.id}/fielding` : `/studies/${s.id}/analysis`);
  };

  const launch = async () => {
    if (isLive) return saveLive();
    const firstBad = stepValid.findIndex((v) => !v);
    if (firstBad >= 0) return showErrors(firstBad);
    // A sample never goes live. Launching one starts a project of your own from its questions.
    const own = existing && !existing.sample ? existing : undefined;
    const s = toStudy('fielding', own ?? null);
    let acc = account;
    if (!acc && session) {
      setLaunching(true);
      acc = await refreshAccount().catch(() => null);
      setLaunching(false);
      if (!acc && !useCloud.getState().needsProfile) {
        toast('Could not check your account. Check your connection and try again.', 'error');
        return;
      }
    }
    if (!acc) {
      // Without an account there is nowhere to collect real answers. Keep the draft and say what is left to do.
      const draft = { ...s, status: 'draft' as const, launchedAt: undefined };
      if (own) updateStudy(own.id, draft);
      else {
        addStudy(draft);
        navigate(`/studies/new?draft=${draft.id}&step=3`, { replace: true });
      }
      rememberReturn(`/studies/new?draft=${draft.id}&step=3`);
      setNeedsAccount(true);
      return;
    }
    const cap = ACTIVE_STUDY_LIMIT[acc.effective] ?? 1;
    const active = studies.filter((x) => x.live && x.status === 'fielding' && x.id !== s.id).length;
    if (active >= cap) {
      toast(`Your plan runs ${cap} live ${cap === 1 ? 'study' : 'studies'} at a time. Close one or upgrade.`, 'error', { label: 'See plans', href: '/settings/billing' });
      return;
    }
    setLaunching(true);
    try {
      const max = await publishStudy(s, 'fielding');
      const live = { ...s, live: true, sample: false, targetResponses: Math.min(s.targetResponses, max), responses: [] as typeof s.responses };
      if (own) updateStudy(own.id, live);
      else addStudy(live);
      toast(
        max < s.targetResponses
          ? `"${s.name}" is live. Your plan collects up to ${num(max)} answers per study, so that is now the target.`
          : `"${s.name}" is live. Share the link to start collecting answers.`,
      );
      navigate(`/studies/${s.id}/fielding`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not launch the survey.', 'error');
    } finally {
      setLaunching(false);
    }
  };

  const [importId, setImportId] = useState<string | null>(null);
  const importInto = useStore((s) => s.studies.find((x) => x.id === importId));
  const startImport = () => {
    const firstBad = stepValid.findIndex((v) => !v);
    if (firstBad >= 0) return showErrors(firstBad);
    // Like launching, importing into a sample starts a project of your own from its questions.
    const own = existing && !existing.sample ? existing : undefined;
    const s = toStudy('draft', own ?? null);
    if (own) updateStudy(own.id, s);
    else {
      addStudy(s);
      navigate(`/studies/new?draft=${s.id}&step=3`, { replace: true });
    }
    setImportId(s.id);
  };

  const sym = currencySymbol(d.currency);
  const err = (k: string) => (touched ? errors[k] : undefined);

  return (
    <div className="mx-auto max-w-5xl">
      <button onClick={() => navigate('/studies')} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft size={14} /> Studies
      </button>
      <PageHeader
        title={existing ? `${imported ? 'Edit details' : isLive ? 'Edit survey' : 'Continue setup'} · ${existing.name}` : 'New study'}
        description={
          imported
            ? 'Fix the name, product, currency or billing period. The answers you imported stay as they are.'
            : 'Ask your buyers four price questions. You get the range they accept, a price to start with, and how both change by company size.'
        }
        actions={
          <Button icon={<Save size={15} />} disabled={launching} onClick={isLive ? saveLive : saveDraft}>
            {isLive ? 'Save changes' : 'Save draft'}
          </Button>
        }
      />

      {/* Stepper */}
      {!imported && (
      <ol className="mb-6 grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              onClick={() => {
                const blocked = stepValid.slice(0, i).findIndex((v) => !v);
                if (i <= step || blocked < 0) setStep(i);
                else showErrors(blocked);
              }}
              aria-current={i === step ? 'step' : undefined}
              className="group w-full text-left"
            >
              <div className={clsx('h-1 rounded-full transition-colors', i <= step ? 'bg-brand-600' : 'bg-line')} />
              <div className="mt-2 flex items-center gap-2 text-[13px]">
                <span
                  className={clsx(
                    'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold',
                    i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-ink text-white' : 'bg-sunken text-muted ring-1 ring-line',
                  )}
                >
                  {i < step ? <Check size={12} /> : i + 1}
                </span>
                <span className={clsx('font-medium', i === step ? 'text-ink' : 'text-muted group-hover:text-ink')}>{label}</span>
              </div>
            </button>
          </li>
        ))}
      </ol>
      )}

      <motion.div ref={panel} tabIndex={-1} role="group" aria-label={imported ? 'Study details' : `Step ${step + 1} of 4: ${STEPS[step]}`} className="outline-none" key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }}>
          {step === 0 && (
            <Card className="grid gap-5 p-6 md:grid-cols-2">
              <div className="md:col-span-2">
                <Label htmlFor="name">Study name</Label>
                <Input id="name" placeholder="e.g. Pro plan pricing, Q4" value={d.name} invalid={!!err('name')} onChange={(e) => setD({ ...d, name: e.target.value })} />
                <FieldError>{err('name')}</FieldError>
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="product" hint="Buyers see this name">
                  Product or plan being priced
                </Label>
                <Input id="product" placeholder="e.g. your Pro plan" value={d.product} invalid={!!err('product')} onChange={(e) => setD({ ...d, product: e.target.value })} />
                <FieldError>{err('product')}</FieldError>
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="desc" hint="Optional">
                  Description, for you only
                </Label>
                <Textarea id="desc" rows={2} placeholder="What decision will this study inform?" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="currency">Currency</Label>
                <Select id="currency" disabled={priceLocked} value={d.currency} onChange={(e) => setD({ ...d, currency: e.target.value as Currency })}>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="billing">Billing period</Label>
                <Select
                  id="billing"
                  disabled={priceLocked}
                  value={d.billing}
                  onChange={(e) => {
                    const billing = e.target.value as BillingPeriod;
                    const qs = { ...d.questions };
                    QKEYS.forEach((k) => (qs[k] = switchPeriod(qs[k], billing)));
                    setD({ ...d, billing, questions: qs });
                  }}
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </Select>
              </div>
              {priceLocked && (
                <p className="-mt-2 text-[12.5px] text-muted md:col-span-2">
                  Currency and billing period are locked, because people have already answered with these. To change them, duplicate the study.
                </p>
              )}
            </Card>
          )}

          {step === 1 && (
            <Card className="grid gap-8 p-6 md:grid-cols-[1.3fr_1fr]">
              <div>
                <div className="mb-1 text-[15px] font-semibold">Company sizes</div>
                <p className="mb-5 text-[13px] text-muted">Who you hope to hear from. Change one and the others adjust to keep the total at 100%.</p>
                <div className="space-y-5">
                  {SEGMENTS.map((seg) => (
                    <div key={seg}>
                      <div className="mb-1 flex items-baseline justify-between text-[13px]">
                        <span className="font-medium text-ink-2">
                          {SEGMENT_LABEL[seg]} <span className="font-normal text-muted">{SEGMENT_SIZE[seg]}</span>
                        </span>
                        <span className="text-ink tabular">
                          {d.mix[seg]}% <span className="text-faint">· {num(Math.round((d.target * d.mix[seg]) / 100))} answers</span>
                        </span>
                      </div>
                      <Slider label={`${SEGMENT_LABEL[seg]} share`} min={0} max={100} value={d.mix[seg]} onChange={(v) => setD({ ...d, mix: rebalance(d.mix, seg, v) })} />
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex h-2.5 overflow-hidden rounded-full">
                  <div className="bg-brand-300 transition-all" style={{ width: `${d.mix.smb}%` }} />
                  <div className="bg-brand-600 transition-all" style={{ width: `${d.mix.mid}%` }} />
                  <div className="bg-brand-900 transition-all" style={{ width: `${d.mix.ent}%` }} />
                </div>
              </div>
              <div>
                <Label htmlFor="target" hint={`${MIN_ANSWERS} to ${num(MAX_TARGET)}`}>
                  Target answers
                </Label>
                <Input
                  id="target"
                  type="number"
                  min={MIN_ANSWERS}
                  max={MAX_TARGET}
                  value={d.target || ''}
                  invalid={!!errors.target}
                  onChange={(e) => setD({ ...d, target: Number(e.target.value) })}
                />
                <FieldError>{errors.target}</FieldError>
                {!errors.target && !isLive && d.target > answerLimit && (
                  <p className="mt-1.5 text-[12.5px] leading-snug text-ink-2">
                    {account ? 'Your plan' : 'A free account'} collects up to {num(answerLimit)} answers per study.{' '}
                    <Link to="/pricing" className="font-semibold text-brand-800 underline underline-offset-2">
                      Compare plans
                    </Link>
                  </p>
                )}
                <div className="mt-2">
                  <Slider label="Target answers" min={MIN_ANSWERS} max={500} step={10} value={Math.max(50, Math.min(500, d.target))} onChange={(v) => setD({ ...d, target: v })} />
                </div>
                <div className="mt-5 rounded-[10px] bg-sunken p-4 text-[13px] text-ink-2">
                  <div className="flex items-center gap-2 font-medium">
                    <Users size={15} className="text-brand-700" /> What {num(d.target)} answers can tell you
                  </div>
                  <p className="mt-1.5 leading-relaxed text-muted">
                    Each percentage on the chart is accurate to within about {(98 / Math.sqrt(Math.max(1, d.target))).toFixed(0)} points either way. The smallest group ({SEGMENT_LABEL[SEGMENTS.reduce((a, b) => (d.mix[a] < d.mix[b] ? a : b))]}) gets{' '}
                    {num(Math.round((d.target * Math.min(d.mix.smb, d.mix.mid, d.mix.ent)) / 100))} answers
                    {Math.round((d.target * Math.min(d.mix.smb, d.mix.mid, d.mix.ent)) / 100) < MIN_ANSWERS ? `, below the ${MIN_ANSWERS} we need to recommend a price for it.` : ', enough for a recommendation of its own.'}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {step === 2 && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="p-6">
                <div className="mb-1 flex items-center justify-between">
                  <div className="text-[15px] font-semibold">Questions</div>
                  <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => setD({ ...d, questions: defaultQuestions(d.billing) })}>
                    Reset wording
                  </Button>
                </div>
                <p className="mb-4 text-[13px] text-muted">
                  The four standard questions of the Van Westendorp method. Buyers see your product name in place of <code className="rounded bg-sunken px-1">{'{product}'}</code>.
                </p>
                <div className="space-y-4">
                  {QKEYS.map((k, i) => (
                    <div key={k}>
                      <Label htmlFor={k}>
                        {i + 1}. {QLABEL[k]}
                      </Label>
                      <Textarea id={k} rows={2} value={d.questions[k]} onChange={(e) => setD({ ...d, questions: { ...d.questions, [k]: e.target.value } })} />
                      <FieldError>{err(k)}</FieldError>
                    </div>
                  ))}
                </div>
              </Card>
              <RespondentPreview d={d} sym={sym} />
            </div>
          )}

          {step === 3 && (
            <Card className="p-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <div className="text-[15px] font-semibold">Ready to {isLive ? 'save' : 'launch'}</div>
                  <p className="mt-1 text-[13px] text-muted">
                    {isLive
                      ? 'Changes apply to new answers. Answers you already have are kept.'
                      : 'You get a survey link to send to your buyers. When you open Goldilocks after the target is reached, the survey closes and the result is ready.'}
                  </p>
                  <dl className="mt-5 divide-y divide-line rounded-[10px] border border-line text-[13px]">
                    {[
                      ['Study', d.name || '—'],
                      ['Product', d.product || '—'],
                      ['Prices', `${d.currency} per ${d.billing === 'monthly' ? 'month' : 'year'}`],
                      ['Target', `${num(d.target)} answers`],
                      ['Company sizes', SEGMENTS.map((s) => `${SEGMENT_LABEL[s]} ${d.mix[s]}%`).join(' · ')],
                      ['Questions', '4, about a minute to answer'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                        <dt className="text-muted">{k}</dt>
                        <dd className="text-right font-medium text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {needsAccount && !account ? (
                  <div role="status" className="self-start rounded-[10px] border border-line-strong bg-brand-50 p-5">
                    <div className="flex items-center gap-2 text-[15px] font-semibold text-brand-900">
                      <Check size={16} /> Your draft is saved
                    </div>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
                      {session
                        ? 'Finish setting up your account to publish the survey. You come back to this step afterwards.'
                        : 'Create a free account to publish the survey and collect answers. No card. You come back to this step afterwards.'}
                    </p>
                    <Button variant="primary" size="lg" className="mt-5 w-full" iconRight={<ArrowRight size={16} />} autoFocus onClick={() => navigate('/start?plan=free')}>
                      {session ? 'Finish my account' : 'Create a free account'}
                    </Button>
                    {!session && (
                      <p className="mt-3 text-center text-[13px] text-muted">
                        Already have one?{' '}
                        <Link to={`/signin?next=${encodeURIComponent(`/studies/new?draft=${existing?.id ?? ''}&step=3`)}`} className="font-semibold text-brand-800 underline underline-offset-2">
                          Sign in
                        </Link>
                      </p>
                    )}
                    <p className="mt-4 border-t border-line-strong pt-4 text-[13px] leading-relaxed text-ink-2">
                      Already have answers from another survey tool?{' '}
                      <button className="font-semibold text-brand-800 underline underline-offset-2" onClick={startImport}>
                        Import a CSV
                      </button>
                      . That works without an account.
                    </p>
                  </div>
                ) : (
                <div className="flex flex-col self-start rounded-[10px] bg-brand-50 p-5 ring-1 ring-brand-100">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-brand-900">
                      <Link2 size={15} /> {isLive ? 'Survey link' : 'Your link will look like this'}
                    </div>
                    <div className="mt-2 truncate rounded-[10px] bg-surface px-3 py-2 font-mono text-[12px] text-ink-2 ring-1 ring-line">
                      {window.location.origin}/s/{existing?.slug ?? `${slugify(d.name || 'study')}-xxxx`}
                    </div>
                    <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                      {isLive ? 'Anyone with the link can answer.' : 'Send it to your buyers. Already have their answers? Import a CSV and skip the link.'}
                    </p>
                  </div>
                  <Button variant="primary" size="lg" className="mt-5" icon={isLive ? <Save size={17} /> : <Rocket size={17} />} disabled={launching} onClick={launch}>
                    {isLive ? 'Save changes' : launching ? 'Publishing…' : account ? 'Launch study' : 'Save and get my link'}
                  </Button>
                  {!isLive && (
                    <Button className="mt-2" icon={<FileUp size={15} />} disabled={launching} onClick={startImport}>
                      Import a CSV instead
                    </Button>
                  )}
                </div>
                )}
              </div>
            </Card>
          )}
      </motion.div>

      {imported ? (
        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={saveLive}>
            Save changes
          </Button>
        </div>
      ) : (
      <div className="mt-6 flex items-center justify-between">
        <Button variant="ghost" icon={<ArrowLeft size={15} />} disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
          Back
        </Button>
        {step < 3 && (
          <Button variant="primary" iconRight={<ArrowRight size={15} />} onClick={next}>
            Continue to {STEPS[step + 1]}
          </Button>
        )}
      </div>
      )}
      {importInto && <ImportCsvModal study={importInto} open onClose={() => setImportId(null)} />}
    </div>
  );
}

/** The largest answer limit of any plan. The plan's own limit still applies when the survey is published. */
const MAX_TARGET = 5000;

function RespondentPreview({ d, sym }: { d: Draft; sym: string }) {
  const empty = { tooCheap: '', cheap: '', expensive: '', tooExpensive: '' };
  const [vals, setVals] = useState<Record<keyof SurveyQuestions, string>>(empty);
  const [submitted, setSubmitted] = useState(false);
  const [size, setSize] = useState<Segment | null>(null);
  const nums = QKEYS.map((k) => Number(vals[k]));
  const filled = QKEYS.filter((k) => vals[k] !== '').length;
  let orderError: string | null = null;
  for (let i = 1; i < 4; i++) {
    if (vals[QKEYS[i]] !== '' && vals[QKEYS[i - 1]] !== '' && nums[i] <= nums[i - 1]) {
      orderError = `This should be higher than your answer to question ${i}.`;
      break;
    }
  }
  return (
    <div className="lg:sticky lg:top-4 lg:self-start">
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted">
        <Eye size={14} /> What your buyers see
      </div>
      <div className="overflow-hidden rounded-[10px] border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-1.5 border-b border-line bg-sunken px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="ml-3 text-[11px] text-faint">Survey · {d.product || 'Your product'}</span>
        </div>
        <div className="p-5">
          <div className="mb-1 text-[11px] font-semibold tracking-wide text-brand-700 uppercase">Pricing survey · 1 minute</div>
          <div className="mb-4 h-1 overflow-hidden rounded-full bg-sunken">
            <div className="h-full bg-brand-500 transition-all" style={{ width: `${(filled / 4) * 100}%` }} />
          </div>
          <div className="mb-5">
            <div id="preview-size" className="mb-1.5 text-[13.5px] font-medium">How large is your company?</div>
            <div role="group" aria-labelledby="preview-size" className="grid grid-cols-3 gap-1.5">
              {SEGMENTS.map((s) => (
                <button
                  key={s}
                  aria-pressed={size === s}
                  onClick={() => setSize(s)}
                  className={clsx('rounded-[10px] border px-1.5 py-2 text-[12px] leading-tight', size === s ? 'border-brand-600 bg-brand-50 font-medium text-brand-900' : 'border-line-strong text-ink-2 hover:border-brand-400')}
                >
                  {SEGMENT_SIZE[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            {QKEYS.map((k, i) => (
              <div key={k}>
                <label htmlFor={`preview-${k}`} className="mb-1.5 block text-[13.5px] leading-snug text-ink">
                  <span className="mr-1 text-faint">{i + 1}.</span>
                  {fill(d.questions[k], d.product)}
                </label>
                <Input
                  id={`preview-${k}`}
                  prefix={sym}
                  suffix={d.billing === 'monthly' ? '/ month' : '/ year'}
                  type="number"
                  min={0}
                  placeholder="0"
                  value={vals[k]}
                  onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
                />
              </div>
            ))}
          </div>
          <AnimatePresence>
            {orderError && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 text-[12px] text-dear-deep">
                {orderError}
              </motion.p>
            )}
          </AnimatePresence>
          {submitted ? (
            <div className="mt-5 rounded-[10px] bg-brand-50 p-3 text-center text-[12.5px] text-brand-900 ring-1 ring-brand-100">
              <div className="font-semibold">Thanks, that's everything.</div>
              <div className="mt-0.5 text-brand-800/80">People see this when they finish.</div>
              <button className="mt-2 text-[12px] font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={() => { setVals(empty); setSize(null); setSubmitted(false); }}>
                Reset preview
              </button>
            </div>
          ) : (
            <button
              disabled={filled < 4 || !!orderError}
              onClick={() => setSubmitted(true)}
              className="mt-5 h-9 w-full rounded-[10px] bg-brand-700 text-[13px] font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit answers
            </button>
          )}
          <p className="mt-2 text-center text-[11px] text-faint">Preview answers aren't recorded.</p>
        </div>
      </div>
    </div>
  );
}
