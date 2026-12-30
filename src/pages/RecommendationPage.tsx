import { ArrowRight, Check, Copy, FilePenLine, Link2, Printer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { EarlierComments, ThreadBox, type CommentActions } from '../components/comments';
import { NumberField } from '../components/NumberField';
import { StageTeaser, useProject } from '../components/project';
import { RangeStrip } from '../components/RangeStrip';
import { RecommendationDoc, type RecommendationView } from '../components/RecommendationDoc';
import { CopyLink, OldVersion, ShareDialog, SharePanel } from '../components/SharePanel';
import { Button, Label, Slider, Textarea } from '../components/ui';
import { UnlockPanel } from '../components/UnlockPanel';
import { PROJECT_PRICE } from '../data/pricing';
import { useAuthor } from '../lib/author';
import { copyFormatted } from '../lib/copy';
import { count } from '../lib/counts';
import { useLocked } from '../lib/payments';
import { deleteComment, sendComment, setCommentDone, sharedUrl, useShared } from '../lib/shares';
import { currencySymbol, money, num, relativeTime, uid } from '../logic/format';
import { memoToHtml, memoToText } from '../logic/memoFormat';
import { memosOf, NEW_PROJECT, projectHref } from '../logic/project';
import { DEFAULT_TEST, plain, recommend, recommendationToMarkdown, type Recommendation } from '../logic/recommendation';
import { recommendationFor } from '../logic/recommendOption';
import { pageToShare, placeThreads, threadsOf } from '../logic/sharedPage';
import type { Study } from '../logic/types';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';
import { exampleStudy } from './RangePage';

export const textHref = (projectId: string, textId: string) => `${projectHref(projectId, 'recommendation')}/text/${textId}`;

/** The project's recommendation: the option that was picked, or a price. The note is left out so typing it does not redo the maths. */
export function useRecommendation(study: Study | undefined): Recommendation | null {
  const trim = useStore((s) => s.settings.defaults.trimOutliers);
  const { price, currentPrice, buyers, buyRate } = study?.rec ?? {};
  // Trying things out on the plans screen changes the project all the time, but not what was picked.
  const pack = study?.pack;
  const option = pack?.options.find((o) => o.id === pack.chosen);
  return useMemo(
    () => (study ? recommendationFor(study, trim) : null),
    // Only these parts of the project change the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [study?.id, study?.responses, study?.product, study?.name, study?.currency, study?.billing, price, currentPrice, buyers, buyRate, trim, option?.id, option?.updatedAt, option && pack?.today, option && pack?.features, option && pack?.market, option && pack?.unsold],
  );
}

export function RecommendationPage() {
  const study = useProject();
  const r = useRecommendation(study);
  if (!study || !r) return <EmptyRecommendation study={study} />;
  return <Ready key={study.id} study={study} r={r} />;
}

function EmptyRecommendation({ study }: { study: Study | undefined }) {
  const navigate = useNavigate();
  const ex = exampleStudy();
  const r = useMemo(() => recommend(ex)!, [ex]);
  const n = study?.responses.length ?? 0;
  const unclear = n >= MIN_ANSWERS;
  const locked = useLocked(study);
  return (
    <StageTeaser
      title="Your recommendation goes here"
      body={
        unclear
          ? `You have ${num(n)} answers, but they do not form a clear range, so there is no price to recommend yet. The range page shows what is off.`
          : `One page with the price, the reason, the risk and how to test it, ready to share. It appears at ${MIN_ANSWERS} answers.${n ? ` You have ${num(n)}.` : ''}${locked ? ` The price and the reasons are free, the rest is $${PROJECT_PRICE} once.` : ''}`
      }
      action={
        <Button variant="primary" size="lg" onClick={() => navigate(study ? projectHref(study.id, unclear ? 'range' : 'ask') : NEW_PROJECT)}>
          {unclear ? 'See the range' : study && study.status !== 'draft' ? 'Get more answers' : 'Finish the survey'}
        </Button>
      }
      exampleTo={projectHref(ex.id, 'recommendation')}
    >
      <p className="font-display text-[clamp(24px,2.4vw,32px)] leading-tight">{r.title}</p>
      <p className="mt-2 text-[15px] text-ink-2">{plain(r.summary)}</p>
      <RangeStrip className="mt-6" currency={ex.currency} price={r.price} rows={[{ label: 'All buyers', low: r.range[0], high: r.range[1], best: r.price }]} />
      <p className="mt-6 border-t border-line pt-4 text-[15px] leading-relaxed text-ink-2">{plain(r.why[1])}</p>
    </StageTeaser>
  );
}

function Ready({ study, r }: { study: Study; r: Recommendation }) {
  const addMemo = useStore((s) => s.addMemo);
  const allMemos = useStore((s) => s.memos);
  const texts = useMemo(() => memosOf(allMemos, study.id), [allMemos, study.id]);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const author = useAuthor();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const note = study.rec?.note ?? '';
  const today = study.rec?.currentPrice ?? null;
  const live = study.status === 'fielding';
  const view: RecommendationView = {
    r,
    currency: study.currency,
    today,
    note,
    from: study.name,
    date: new Date().toISOString(),
    collecting: live && !study.sample ? 'Answers are still coming in, so this can move.' : undefined,
  };

  const locked = useLocked(study);
  // The rest opened under someone's hands, by a free trial for example: read on from there.
  const wasLocked = useRef(locked);
  useEffect(() => {
    if (wasLocked.current && !locked && document.activeElement === document.body && document.getElementById('content')?.scrollTop) {
      const rest = document.getElementById('rest');
      rest?.scrollIntoView();
      rest?.focus({ preventScroll: true });
    }
    wasLocked.current = locked;
  }, [locked]);
  useEffect(() => void count('recommendation_viewed', study), [study.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const { can, signedIn, shared, look } = useShared(study.id, study.sample);
  const [params, setParams] = useSearchParams();
  const [sharing, setSharing] = useState(false);
  // Back from signing up to share. The dialog opens again by itself.
  const cameBack = params.get('share') === '1';
  useEffect(() => {
    if (!cameBack || !can) return;
    setSharing(true);
    setParams({}, { replace: true });
  }, [cameBack, can, setParams]);
  const page = pageToShare(view);
  const slug = shared?.slug;
  const { at, rest } = useMemo(() => {
    // A comment on a line that is not on screen goes to the list under the page, so none gets lost.
    const lines = locked ? Object.fromEntries(Object.entries(page.lines).filter(([id]) => !/^(risk|test)\./.test(id))) : page.lines;
    return placeThreads(threadsOf(shared?.comments ?? []), lines);
  }, [shared, page.stamp, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const unanswered = [...Object.values(at).flat(), ...rest].filter((t) => !t.done).length;
  const actions: CommentActions = {
    name: author,
    answer: slug ? async (to, name, body) => { await sendComment(slug, { answer: to.id }, name, body); await look(); } : undefined,
    canRemove: () => true,
    remove: async (c) => { await deleteComment(c.id); await look(); toast('The comment is deleted.'); },
    settle: async (c, done) => { await setCommentDone(c.id, done); await look(); },
  };
  // A notice about a comment leads to the comment, once.
  const { hash } = useLocation();
  const [found, setFound] = useState(false);
  useEffect(() => {
    if (hash !== '#comments' || found || !shared) return;
    setFound(true);
    window.setTimeout(() => (document.querySelector('[data-thread="open"]') ?? document.querySelector('[data-thread]'))?.scrollIntoView({ block: 'center' }), 60);
  }, [hash, found, shared]);

  const copy = async () => {
    const md = recommendationToMarkdown(r, note);
    if (!(await copyFormatted(memoToHtml(md), memoToText(md)))) {
      toast('Your browser blocked the copy. Choose Edit the text, then select it and copy it from there.', 'error');
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };
  const edit = () => {
    const at = new Date().toISOString();
    const id = uid('memo');
    addMemo({ id, title: r.title, scenarioId: '', studyId: study.id, content: recommendationToMarkdown(r, note), createdAt: at, updatedAt: at, author, status: 'draft' });
    navigate(textHref(study.id, id));
  };

  return (
    <div className="grid gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_288px] print:block">
      <div className="min-w-0">
        {(!locked || slug) && <div className="mb-4 flex flex-wrap items-center gap-2.5 no-print">
          {can && !slug && (
            <Button variant="primary" size="lg" icon={<Link2 size={16} />} disabled={signedIn && shared === undefined} onClick={() => setSharing(true)}>
              Share with a link
            </Button>
          )}
          {slug && <CopyLink url={sharedUrl(slug)} />}
          {!locked && <Button variant={can ? 'secondary' : 'primary'} size="lg" icon={<Printer size={16} />} onClick={() => window.print()}>
            Print or save as PDF
          </Button>}
          {!locked && <Button size="lg" icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copy}>
            {copied ? 'Copied' : 'Copy the text'}
          </Button>}
          {!locked && <Button size="lg" variant="ghost" icon={<FilePenLine size={16} />} onClick={edit}>
            Edit the text
          </Button>}
        </div>}
        {shared && !locked && <OldVersion projectId={study.id} shared={shared} page={page} look={look} />}
        <RecommendationDoc view={view} locked={locked ? <UnlockPanel study={study} r={r} /> : undefined} extras={(id) => at[id]?.map((t) => <ThreadBox key={t.comments[0].id} thread={t} actions={actions} />)} />
        <EarlierComments threads={rest} actions={actions} />
        {can && !locked && <ShareDialog open={sharing} onClose={() => setSharing(false)} projectId={study.id} signedIn={signedIn} shared={shared} page={page} look={look} />}
      </div>
      <aside className="space-y-9 no-print xl:sticky xl:top-6 xl:self-start">
        {shared && <SharePanel projectId={study.id} shared={shared} look={look} unanswered={unanswered} />}
        <Settings study={study} r={r} locked={locked} />
        {texts.length > 0 && (
          <section>
            <h2 className="text-[16px] font-semibold">Versions you edited</h2>
            <ul className="mt-2 border-b border-line">
              {texts.map((t) => (
                <li key={t.id} className="border-t border-line">
                  <Link to={textHref(study.id, t.id)} className="block py-2.5 text-[14.5px] leading-snug font-medium underline-offset-4 hover:underline">
                    {t.title}
                    <span className="block text-[13px] font-normal text-muted">Edited {relativeTime(t.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {study.sample && (
          <p className="border-t border-line pt-5 text-[14.5px] leading-relaxed text-ink-2">
            This is what you get at the end.{' '}
            <Link to={NEW_PROJECT} className="inline-flex items-center gap-1 font-semibold text-pine underline underline-offset-4">
              Start my own <ArrowRight size={14} aria-hidden />
            </Link>
          </p>
        )}
      </aside>
    </div>
  );
}

/** A number that can be left empty. Only sensible values are saved. */
function Settings({ study, r, locked }: { study: Study; r: Recommendation; locked: boolean }) {
  const update = useStore((s) => s.updateRecommendation);
  const updatePack = useStore((s) => s.updatePack);
  const toast = useStore((s) => s.toast);
  const saved = study.pack?.options ?? [];
  const compareHref = `${projectHref(study.id, 'packages')}?view=compare`;
  const priceOnly = () => {
    const before = study.pack;
    updatePack(study.id, (p) => p && (({ chosen: _, ...rest }) => rest)(p));
    toast('This page now recommends one price.', 'info', { label: 'Undo', run: () => updatePack(study.id, () => before) });
  };
  const rec = study.rec ?? {};
  const best = r.vw.opp!;
  const small = best < 10;
  const top = Math.ceil(r.range[1] * 1.3);
  const bestText = money(best, study.currency, small && best % 1 !== 0 ? 2 : 0);
  const per = study.billing === 'annual' ? '/ year' : '/ month';
  const set = (v: number | undefined) => update(study.id, { price: v === undefined || v === Math.round(best) ? undefined : v });
  return (
    <section>
      <h2 className="font-display text-[20px] leading-tight">Make it fit your business</h2>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">The page updates as you type.</p>
      {r.option ? (
        <div className="mt-5 border-y border-line py-4 text-[14.5px] leading-relaxed">
          <p className="text-ink-2">
            This page recommends the saved option <span className="font-semibold text-ink">{r.option.name}</span>.
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            <Link to={compareHref} className="inline-flex min-h-8 items-center font-semibold text-pine underline underline-offset-4">
              Pick another option
            </Link>
            <button type="button" onClick={priceOnly} className="min-h-8 font-semibold text-pine underline underline-offset-4">
              Recommend one price instead
            </button>
          </div>
        </div>
      ) : (
        saved.length > 0 && (
          <p className="mt-5 border-y border-line py-4 text-[14.5px] leading-relaxed text-ink-2">
            You saved {saved.length === 1 ? 'a set of plans' : `${num(saved.length)} sets of plans`}.{' '}
            <Link to={compareHref} className="font-semibold text-pine underline underline-offset-4">
              Recommend {saved.length === 1 ? 'it' : 'one of them'} instead
            </Link>
          </p>
        )
      )}
      <div className="mt-5 space-y-5">
        {!r.option && <div>
          <NumberField id="rec-price" label="Price to recommend" value={r.price} prefix={currencySymbol(study.currency)} suffix={per} min={0.01} max={1_000_000} error="Enter a price above zero." onCommit={set} />
          {!small && (
            <div className="mt-2">
              <Slider label="Price to recommend" min={Math.max(1, Math.floor(r.range[0] * 0.6))} max={top} step={1} value={Math.min(top, r.price)} onChange={set} />
            </div>
          )}
          <p className="mt-1 text-[14px] leading-relaxed text-muted">
            {r.custom ? (
              <>
                The answers point to {bestText}.{' '}
                <button type="button" className="font-semibold text-pine underline underline-offset-4" onClick={() => set(undefined)}>
                  Use {bestText}
                </button>
              </>
            ) : (
              'Where the fewest buyers object.'
            )}
          </p>
        </div>}
        {!r.option && <NumberField id="rec-today" label="What you charge today" hint="Optional" value={rec.currentPrice} prefix={currencySymbol(study.currency)} suffix={per} min={0.01} max={1_000_000} error="Enter a price above zero." onCommit={(v) => update(study.id, { currentPrice: v })} />}
        {/* These set how long the price test takes, so they come with it. */}
        {!locked && <><NumberField
          id="rec-buyers"
          label="New buyers a month"
          hint={rec.buyers === undefined ? `Assumed ${num(DEFAULT_TEST.buyers)}` : undefined}
          placeholder={String(DEFAULT_TEST.buyers)}
          value={rec.buyers}
          min={1}
          max={1_000_000}
          error="Enter 1 or more."
          onCommit={(v) => update(study.id, { buyers: v })}
        />
        <NumberField
          id="rec-rate"
          label="Share who become customers"
          hint={rec.buyRate === undefined ? `Assumed ${Math.round(DEFAULT_TEST.buyRate * 100)}%` : undefined}
          placeholder={String(DEFAULT_TEST.buyRate * 100)}
          value={rec.buyRate === undefined ? undefined : Math.round(rec.buyRate * 1000) / 10}
          suffix="%"
          min={0.1}
          max={99}
          error="Enter a share between 0.1 and 99."
          onCommit={(v) => update(study.id, { buyRate: v === undefined ? undefined : v / 100 })}
        />
        <p className="-mt-2 text-[13.5px] leading-relaxed text-muted">New buyers are people who start a trial, book a demo or ask for a quote. Both numbers set how long the price test takes.</p></>}
        <div>
          <Label htmlFor="rec-note" hint="Optional">
            Your note at the top
          </Label>
          <Textarea id="rec-note" rows={3} className="text-[15px]" placeholder="What are you asking the reader to decide?" value={rec.note ?? ''} onChange={(e) => update(study.id, { note: e.target.value || undefined })} />
        </div>
      </div>
    </section>
  );
}
