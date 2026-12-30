import { ChevronDown, FileUp, Loader2, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useProject } from '../components/project';
import { hasSurvey, ImportCsvModal } from '../components/study';
import { QKEYS, SurveyPreview } from '../components/SurveyPreview';
import { Button, FieldError, Input, Label, Select, Slider, Textarea } from '../components/ui';
import { defaultQuestions } from '../data/seed';
import { useAuthor } from '../lib/author';
import { refreshAccount, useCloud } from '../lib/cloud';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { count } from '../lib/counts';
import { startOfPage } from '../lib/startOfPage';
import { liveLimit, publishStudy, surveyBrand, useAnswerLimit } from '../lib/surveys';
import { useAbility, NEEDS } from '../lib/abilities';
import { num, slugify, uid } from '../logic/format';
import { askedFrom, featureNames, MAX_ASKED, withAsked } from '../logic/pack';
import { projectHref } from '../logic/project';
import { same } from '../logic/team';
import { SEGMENT_LABEL, SEGMENT_SIZE, SEGMENTS, type AskedFeature, type BillingPeriod, type Currency, type Segment, type SegmentMix, type Study, type SurveyQuestions } from '../logic/types';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';
import { AnswersView } from './AnswersView';

const QLABEL: Record<keyof SurveyQuestions, string> = { tooCheap: 'Too cheap', cheap: 'Cheap', expensive: 'Expensive', tooExpensive: 'Too expensive' };
/** The largest answer limit of any plan. The plan's own limit still applies when the survey is published. */
const MAX_TARGET = 5000;

interface Draft {
  /** Empty means the project is named after the product. */
  name: string;
  product: string;
  about: string;
  brand: string;
  description: string;
  currency: Currency;
  billing: BillingPeriod;
  mix: SegmentMix; // percentages 0-100
  target: number;
  questions: SurveyQuestions;
  /** Features to ask about, one on each line. */
  features: string;
}

/** Rewords a question for the other billing period, keeping any edits and fixing "a" and "an". */
function switchPeriod(q: string, to: BillingPeriod): string {
  return to === 'annual'
    ? q.replace(/\ba monthly\b/g, 'an annual').replace(/\bA monthly\b/g, 'An annual').replace(/\bmonthly\b/g, 'annual')
    : q.replace(/\ban annual\b/g, 'a monthly').replace(/\bAn annual\b/g, 'A monthly').replace(/\bannual\b/g, 'monthly');
}

/** Rebalance the other two company sizes so the mix stays at 100%. */
function rebalance(mix: SegmentMix, seg: Segment, value: number): SegmentMix {
  const others = SEGMENTS.filter((s) => s !== seg);
  const rest = 100 - value;
  const otherTotal = others.reduce((s, k) => s + mix[k], 0);
  const next = { ...mix, [seg]: value } as SegmentMix;
  next[others[0]] = otherTotal === 0 ? Math.round(rest / 2) : Math.round((mix[others[0]] / otherTotal) * rest);
  next[others[1]] = rest - next[others[0]];
  return next;
}

/** The typed list as features. Names the project already knows keep their id, so answers and plans agree. */
function asksOf(text: string, source: Pick<Study, 'pack' | 'asks'> | undefined): AskedFeature[] | undefined {
  const asks = askedFrom(source ?? {}, featureNames(text), Math.max(MAX_ASKED, source?.asks?.length ?? 0));
  return asks.length ? asks : undefined;
}

function fromStudy(s: Study): Draft {
  const smb = Math.round(s.segmentMix.smb * 100);
  const mid = Math.round(s.segmentMix.mid * 100);
  return {
    name: s.name === s.product ? '' : s.name,
    product: s.product,
    about: s.about ?? '',
    brand: s.brand ?? '',
    description: s.description,
    currency: s.currency,
    billing: s.billing,
    mix: { smb, mid, ent: 100 - smb - mid },
    target: s.targetResponses,
    questions: { ...s.questions },
    features: (s.asks ?? []).map((f) => f.name).join('\n'),
  };
}

/** What someone typed, in the form the project keeps it. */
const tidy = (d: Draft): Draft => ({ ...d, name: d.name.trim(), product: d.product.trim(), about: d.about.trim(), brand: d.brand.trim(), description: d.description.trim(), features: featureNames(d.features).join('\n') });

/** Someone else may change the project while this form is open. Fields that were not touched here follow. */
function follow(was: Draft, mine: Draft, now: Draft): Draft {
  const typed = tidy(mine);
  const moved = (Object.keys(now) as (keyof Draft)[]).filter((k) => !same(now[k], was[k]) && same(typed[k], was[k]));
  return moved.length ? { ...mine, ...Object.fromEntries(moved.map((k) => [k, now[k]])) } : mine;
}

export function AskPage() {
  const study = useProject();
  const [params] = useSearchParams();
  const { key: at } = useLocation();
  // The form creates the project while someone types. It has to stay on screen when that happens,
  // and start empty again the next time they open "New project".
  const visit = useRef(at);
  const made = useRef<string | null>(null);
  if (!study && visit.current !== at) {
    visit.current = at;
    made.current = null;
  }
  if (study && study.status !== 'draft' && params.get('edit') === null) return <AnswersView study={study} />;
  const own = !study || made.current === study.id;
  return <AskForm key={own ? `new-${visit.current}` : study.id} existing={study} made={made} />;
}

function AskForm({ existing, made }: { existing: Study | undefined; made: MutableRefObject<string | null> }) {
  const defaults = useStore((s) => s.settings.defaults);
  const addStudy = useStore((s) => s.addStudy);
  const updateStudy = useStore((s) => s.updateStudy);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const author = useAuthor();
  const { ready, session, account } = useCloud();

  const [d, setD] = useState<Draft>(() =>
    existing
      ? fromStudy(existing)
      : {
          name: '',
          product: '',
          about: '',
          brand: '',
          description: '',
          currency: defaults.currency,
          billing: defaults.billing,
          mix: { smb: 45, mid: 35, ent: 20 },
          target: defaults.targetResponses,
          questions: defaultQuestions(defaults.billing),
          features: '',
        },
  );
  const [touched, setTouched] = useState(false);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(!!existing);
  const [importing, setImporting] = useState(false);

  const isLive = !!existing && existing.status !== 'draft';
  /** Its answers came from a file, so there is no survey to set up. Only the details can change. */
  const imported = isLive && !hasSurvey(existing);
  /** Changing these after answers arrive would relabel prices people already gave. */
  const priceLocked = isLive && !imported && existing.responses.length > 0;
  const sample = !!existing?.sample;
  const canAsk = useAbility(NEEDS.featureQuestions, !sample && !imported && (more || !!existing?.asks?.length));
  /** Once someone has picked from the list, another list would mix two different questions. */
  const featuresLocked = isLive && existing.responses.some((r) => r.must || r.extra);
  const inPlans = existing?.pack?.features ?? [];
  const asking = useMemo(() => asksOf(d.features, existing), [d.features, existing]);

  const errors = useMemo(() => {
    const e: Partial<Record<string, string>> = {};
    if (!d.product.trim()) e.product = 'Name the product or plan people will put a price on.';
    if (!imported && !(d.target >= MIN_ANSWERS && d.target <= MAX_TARGET)) e.target = `Set a target between ${MIN_ANSWERS} and ${num(MAX_TARGET)} answers.`;
    QKEYS.forEach((k) => {
      if (d.questions[k].trim().length < 12) e[k] = 'Write a complete question.';
    });
    return e;
  }, [d, imported]);
  const err = (k: string) => (touched ? errors[k] : undefined);

  const toStudy = useCallback(
    (now: Draft, status: Study['status'], source: Study | undefined): Study => {
      const at = new Date().toISOString();
      const id = source?.id ?? uid('study');
      const name = now.name.trim() || now.product.trim() || 'Untitled project';
      const mix = { smb: now.mix.smb / 100, mid: now.mix.mid / 100, ent: now.mix.ent / 100 };
      const base = 40 + 60 * mix.ent + 25 * mix.mid;
      return {
        id,
        // A draft's link follows its name. Once people have the link it never changes.
        slug: source && source.status !== 'draft' ? source.slug : `${slugify(now.product || name)}-${id.slice(-6)}`,
        name,
        product: now.product.trim(),
        about: now.about.trim() || undefined,
        brand: now.brand.trim() || undefined,
        description: now.description.trim(),
        currency: now.currency,
        billing: now.billing,
        status,
        sample: source?.sample ?? false,
        live: source?.live,
        owner: source?.owner ?? author,
        createdAt: source?.createdAt ?? at,
        updatedAt: at,
        launchedAt: source?.launchedAt ?? (status === 'fielding' ? at : undefined),
        completedAt: source?.completedAt,
        segmentMix: mix,
        targetResponses: now.target,
        questions: now.questions,
        responses: source?.responses ?? [],
        rec: source?.rec,
        pack: source?.pack,
        team: source?.team,
        asks: asksOf(now.features, source),
        anchors: source?.anchors ?? { smb: Math.round(base * 0.75), mid: Math.round(base), ent: Math.round(base * 1.45) },
      };
    },
    [author],
  );

  // ---- Saving while someone types -------------------------------------------------------------
  const idRef = useRef<string | null>(existing?.id ?? null);
  const latest = useRef(d);
  latest.current = d;
  const dirty = useRef(false);
  const mounted = useRef(true);

  /** Writes what is on screen to the project, creating it the first time. */
  const save = useCallback((): Study | null => {
    const now = latest.current;
    const current = useStore.getState().studies.find((s) => s.id === idRef.current);
    if (idRef.current && !current) return null; // deleted from the menu
    if (current && current.status !== 'draft') return null; // sent by someone else a moment ago
    if (!current && !now.product.trim()) return null;
    dirty.current = false;
    const s = toStudy(now, 'draft', current);
    if (current) updateStudy(current.id, s);
    else {
      idRef.current = s.id;
      made.current = s.id;
      addStudy(s);
      void count('survey_created', s);
      if (mounted.current) navigate(projectHref(s.id, 'ask'), { replace: true });
    }
    setSaved(true);
    return s;
  }, [addStudy, made, navigate, toStudy, updateStudy]);

  useEffect(() => {
    if (isLive || !dirty.current) return;
    const t = window.setTimeout(save, 600);
    return () => window.clearTimeout(t);
  }, [d, isLive, save]);
  // Leaving within that moment must not lose the last words.
  const saveRef = useRef(save);
  saveRef.current = save;
  const liveRef = useRef(isLive);
  liveRef.current = isLive;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (dirty.current && !liveRef.current) saveRef.current();
    };
  }, []);

  const seen = useRef(existing ? fromStudy(existing) : null);
  useEffect(() => {
    if (!existing) return;
    const was = seen.current;
    const now = fromStudy(existing);
    seen.current = now;
    if (was && !same(was, now)) setD((mine) => follow(was, mine, now));
  }, [existing]);

  const set = (patch: Partial<Draft>) => {
    dirty.current = true;
    if (!isLive) setSaved(false);
    setD((x) => ({ ...x, ...patch }));
  };

  /** Shows what is missing and puts the cursor there. True when something is. */
  const blocked = (fields: string[] = ['product', 'target', ...QKEYS]) => {
    const first = fields.find((k) => errors[k]);
    if (!first) return false;
    setTouched(true);
    if (first !== 'product') setMore(true);
    window.setTimeout(() => document.getElementById(first)?.focus(), 60);
    return true;
  };

  // ---- Launching ------------------------------------------------------------------------------
  const launch = async () => {
    if (busy || blocked()) return;
    const s = save();
    if (!s) return;
    let acc = account;
    if (!acc && session) {
      setBusy(true);
      acc = await refreshAccount().catch(() => null);
      setBusy(false);
      if (!acc && !useCloud.getState().needsProfile) {
        toast('Could not check your account. Check your connection and try again.', 'error');
        return;
      }
    }
    if (!acc) {
      // Real answers need an account to arrive in. The survey is saved, and goes out by itself after sign-up.
      rememberReturn(`${projectHref(s.id, 'ask')}?launch=1`);
      navigate('/start?plan=free');
      return;
    }
    const limit = liveLimit(acc.effective, s.id);
    if (limit) {
      toast(limit, 'error', { label: 'See plans', href: `/settings/billing?project=${s.id}` });
      return;
    }
    setBusy(true);
    try {
      const max = await publishStudy(s, 'fielding');
      updateStudy(s.id, { ...(s.pack ? { pack: withAsked(s.pack, s.asks) } : {}), status: 'fielding', live: true, sample: false, launchedAt: new Date().toISOString(), targetResponses: Math.min(s.targetResponses, max), responses: [] });
      void count('survey_launched', s);
      navigate(projectHref(s.id, 'ask'), { replace: true });
      startOfPage();
    } catch (e) {
      toast(problemText(e, 'Could not publish the survey. Try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  // Back from signing up: publish straight away, because that is what they asked for before.
  const returning = params.get('launch') !== null;
  const fired = useRef(false);
  useEffect(() => {
    if (!returning || !ready || fired.current) return;
    if (!account && session) return; // the account is still loading
    fired.current = true;
    setParams({}, { replace: true });
    if (account) void launch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returning, ready, account, session]);

  /** Saves a project that is already running, closed or imported. The public survey changes first, so the two never differ. */
  const saveLive = async () => {
    if (!existing || blocked(imported ? ['product'] : undefined)) return;
    const s = toStudy(d, existing.status, existing);
    if (existing.live) {
      setBusy(true);
      try {
        await publishStudy(s, existing.status === 'fielding' ? 'fielding' : 'completed');
      } catch (e) {
        toast(problemText(e, 'Could not save the survey. Try again.'), 'error');
        return;
      } finally {
        setBusy(false);
      }
    }
    dirty.current = false;
    updateStudy(existing.id, s.pack ? { ...s, pack: withAsked(s.pack, s.asks) } : s);
    toast('Changes saved');
    navigate(projectHref(existing.id, 'ask'));
    startOfPage();
  };

  const startImport = () => {
    if (blocked(['product'])) return;
    if (save()) setImporting(true);
  };

  /** The example's questions make a good start, so they can become a person's own project. */
  const makeOwn = () => {
    const s = { ...toStudy(d, 'draft', undefined), sample: false };
    addStudy(s);
    void count('survey_created', s);
    navigate(projectHref(s.id, 'ask'));
  };

  const answerLimit = useAnswerLimit(existing);
  const smallest = SEGMENTS.reduce((a, b) => (d.mix[a] < d.mix[b] ? a : b));
  const smallestCount = Math.round((d.target * d.mix[smallest]) / 100);

  if (busy && !isLive)
    return (
      <div className="py-20 text-center" role="status">
        <Loader2 size={26} className="mx-auto animate-spin text-pine" aria-hidden />
        <h1 className="mt-4 font-display text-[30px] leading-tight">Creating your survey link</h1>
        <p className="mt-2 text-[16px] text-muted">This takes a few seconds.</p>
      </div>
    );

  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (sample) makeOwn();
          else if (isLive) void saveLive();
          else void launch();
        }}
      >
        <h1 className="font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]">{imported ? 'Edit the details' : isLive ? 'Edit your survey' : 'What are you pricing?'}</h1>
        <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-2">
          {imported
            ? 'Fix the name, currency or billing period. The answers you imported stay as they are.'
            : isLive
              ? 'Changes apply to new answers. Answers you already have stay as they are.'
              : 'Three answers from you, and your survey is ready to send. Everything else already has a sensible setting.'}
        </p>

        <div className="mt-8 max-w-[560px] space-y-6">
          <div>
            <Label htmlFor="product">Product or plan name</Label>
            <Input
              id="product"
              autoFocus={!existing}
              autoComplete="off"
              placeholder="e.g. Acme Pro plan"
              className="h-12 text-[16px]"
              value={d.product}
              invalid={!!err('product')}
              onChange={(e) => set({ product: e.target.value })}
            />
            <FieldError>{err('product')}</FieldError>
          </div>
          {!imported && (
            <div>
              <Label htmlFor="about" hint="Buyers read this first">
                What it is, in one line
              </Label>
              <Input id="about" autoComplete="off" maxLength={160} placeholder="e.g. Project planning for agencies with 5 to 50 people." className="h-12 text-[16px]" value={d.about} onChange={(e) => set({ about: e.target.value })} />
            </div>
          )}
          <div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="currency">Currency</Label>
                <Select id="currency" className="h-12 text-[16px]" disabled={priceLocked} value={d.currency} onChange={(e) => set({ currency: e.target.value as Currency })}>
                  <option value="USD">US dollar ($)</option>
                  <option value="EUR">Euro (€)</option>
                  <option value="GBP">British pound (£)</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="billing">Price is</Label>
                <Select
                  id="billing"
                  className="h-12 text-[16px]"
                  disabled={priceLocked}
                  value={d.billing}
                  onChange={(e) => {
                    const billing = e.target.value as BillingPeriod;
                    const questions = { ...d.questions };
                    QKEYS.forEach((k) => (questions[k] = switchPeriod(questions[k], billing)));
                    set({ billing, questions });
                  }}
                >
                  <option value="monthly">Per month</option>
                  <option value="annual">Per year</option>
                </Select>
              </div>
            </div>
            {priceLocked && <p className="mt-2 text-[13.5px] text-muted">Locked, because people have already answered with these. To change them, copy this project from the menu above.</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {sample ? (
              <Button type="submit" variant="primary" size="lg">
                Make this my own project
              </Button>
            ) : isLive ? (
              <>
                <Button type="submit" variant="primary" size="lg" disabled={busy}>
                  {busy ? 'Saving…' : 'Save changes'}
                </Button>
                <Button size="lg" type="button" onClick={() => navigate(projectHref(existing.id, 'ask'))}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button type="submit" variant="primary" size="lg">
                  Create my survey
                </Button>
                <Button size="lg" type="button" icon={<FileUp size={16} />} onClick={startImport}>
                  I already have answers (CSV)
                </Button>
              </>
            )}
          </div>
          {!isLive && !sample && (
            <p className="text-[14px] leading-relaxed text-muted" aria-live="polite">
              {account ? 'You get a link to send.' : 'You get a link to send. The link needs a free account, a CSV does not.'}
              {idRef.current && <span className="ml-2 text-ink-2">{saved ? 'Draft saved.' : 'Saving…'}</span>}
            </p>
          )}
        </div>

        <div className="mt-8 max-w-[560px] border-t border-line-strong">
          <button type="button" aria-expanded={more} aria-controls="more-settings" onClick={() => setMore((v) => !v)} className="flex min-h-14 w-full items-center justify-between gap-4 text-left text-[16px] font-semibold">
            <span>
              More settings
              <span className="mt-0.5 block text-[14px] font-normal text-muted">{imported ? 'Project name, private note' : `Question wording, ${canAsk ? 'features, ' : ''}number of answers, company sizes, project name`}</span>
            </span>
            <ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform duration-200 ${more ? 'rotate-180' : ''}`} />
          </button>
          {more && (
            <div id="more-settings" className="space-y-9 pt-4 pb-2">
              <div className="space-y-5">
                <div>
                  <Label htmlFor="name" hint="Only you see it">
                    Project name
                  </Label>
                  <Input id="name" placeholder={d.product.trim() || 'Same as the product'} value={d.name} onChange={(e) => set({ name: e.target.value })} />
                </div>
                {!imported && (
                  <div>
                    <Label htmlFor="brand" hint="Shown at the top of the survey">
                      Your company or your name
                    </Label>
                    <Input id="brand" placeholder={account?.company || 'So buyers know who is asking'} value={d.brand} onChange={(e) => set({ brand: e.target.value })} />
                  </div>
                )}
                <div>
                  <Label htmlFor="desc" hint="Only you see it">
                    Note
                  </Label>
                  <Textarea id="desc" rows={2} placeholder="What will you decide with this?" value={d.description} onChange={(e) => set({ description: e.target.value })} />
                </div>
              </div>

              {!imported && (
                <>
                  <fieldset>
                    <div className="flex items-center justify-between">
                      <legend className="text-[16px] font-semibold">The four questions</legend>
                      <Button type="button" size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => set({ questions: defaultQuestions(d.billing) })}>
                        Reset wording
                      </Button>
                    </div>
                    <p className="mt-1 mb-4 text-[14px] leading-relaxed text-muted">
                      Buyers see your product name in place of {'{product}'}. Keep the meaning of each question, because the range is worked out from it.
                    </p>
                    <div className="space-y-4">
                      {QKEYS.map((k, i) => (
                        <div key={k}>
                          <Label htmlFor={k}>
                            {i + 1}. {QLABEL[k]}
                          </Label>
                          <Textarea id={k} rows={2} value={d.questions[k]} onChange={(e) => set({ questions: { ...d.questions, [k]: e.target.value } })} />
                          <FieldError>{err(k)}</FieldError>
                        </div>
                      ))}
                    </div>
                  </fieldset>

                  {canAsk && (
                    <div>
                      <Label htmlFor="features" hint={featuresLocked ? 'Locked, people have answered' : `Optional, up to ${MAX_ASKED}`}>
                        Features to ask about, one on each line
                      </Label>
                      <Textarea id="features" rows={4} disabled={featuresLocked} placeholder={'Single sign-on\nAPI access\nAudit log'} value={d.features} onChange={(e) => set({ features: e.target.value })} />
                      <p className="mt-2 text-[14px] leading-relaxed text-muted">
                        {asking
                          ? `Adds two questions: which of ${asking.length === 1 ? 'this' : `these ${asking.length}`} must be included, and which are worth paying extra for. You use the answers in Packages.`
                          : 'Adds two questions: which features must be included, and which are worth paying extra for. Useful when you also want to change your plans.'}
                      </p>
                      {!featuresLocked && !d.features.trim() && inPlans.length > 0 && (
                        <button type="button" className="mt-2 text-[14px] font-semibold text-pine underline underline-offset-4" onClick={() => set({ features: inPlans.slice(0, MAX_ASKED).map((f) => f.name).join('\n') })}>
                          Use the features in my plans
                        </button>
                      )}
                    </div>
                  )}

                  <div>
                    <Label htmlFor="target" hint={`${MIN_ANSWERS} to ${num(MAX_TARGET)}`}>
                      Close the survey after this many answers
                    </Label>
                    <Input id="target" type="number" min={MIN_ANSWERS} max={MAX_TARGET} value={d.target || ''} invalid={!!errors.target} onChange={(e) => set({ target: Number(e.target.value) })} />
                    <FieldError>{errors.target}</FieldError>
                    <div className="mt-2">
                      <Slider label="Number of answers" min={MIN_ANSWERS} max={500} step={10} value={Math.max(MIN_ANSWERS, Math.min(500, d.target))} onChange={(v) => set({ target: v })} />
                    </div>
                    {!errors.target && !isLive && d.target > answerLimit && (
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
                        {account ? 'Your plan' : 'A free account'} collects up to {num(answerLimit)} answers for each survey, so it closes there.{' '}
                        <Link to="/pricing" className="font-semibold text-pine underline underline-offset-4">
                          Compare plans
                        </Link>
                      </p>
                    )}
                    {!errors.target && (
                      <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                        With {num(d.target)} answers, each percentage is accurate to about {(98 / Math.sqrt(Math.max(1, d.target))).toFixed(0)} points either way.
                      </p>
                    )}
                  </div>

                  <fieldset>
                    <legend className="text-[16px] font-semibold">Company sizes you hope to hear from</legend>
                    <p className="mt-1 mb-4 text-[14px] leading-relaxed text-muted">
                      A guide for you, not a filter. {SEGMENT_LABEL[smallest]} would get {num(smallestCount)} answers,{' '}
                      {smallestCount < MIN_ANSWERS ? `below the ${MIN_ANSWERS} a price of its own needs.` : 'enough for a price of its own.'}
                    </p>
                    <div className="space-y-4">
                      {SEGMENTS.map((seg) => (
                        <div key={seg}>
                          <div className="mb-1 flex items-baseline justify-between text-[14px]">
                            <span className="font-medium">
                              {SEGMENT_LABEL[seg]} <span className="font-normal text-muted">{SEGMENT_SIZE[seg]}</span>
                            </span>
                            <span className="tabular">{d.mix[seg]}%</span>
                          </div>
                          <Slider label={`${SEGMENT_LABEL[seg]} share`} min={0} max={100} value={d.mix[seg]} onChange={(v) => set({ mix: rebalance(d.mix, seg, v) })} />
                        </div>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
            </div>
          )}
        </div>
      </form>

      {!imported && (
        <div className="lg:sticky lg:top-6 lg:self-start">
          <SurveyPreview d={{ ...d, brand: surveyBrand({ brand: d.brand, sample }), features: canAsk ? asking : undefined }} />
        </div>
      )}
      {importing && existing && <ImportCsvModal study={existing} open onClose={() => setImporting(false)} />}
    </div>
  );
}
