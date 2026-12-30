import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Copy, ExternalLink, FileUp, Mail, Pencil } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { hasSurvey, ImportCsvModal } from '../components/study';
import { Button, ConfirmModal, Textarea } from '../components/ui';
import { copyText } from '../lib/copy';
import { useCloud } from '../lib/cloud';
import { liveLimit, publishStudy, useAnswerLimit } from '../lib/surveys';
import { money, num, relativeTime, shortDate, timeOfDay } from '../logic/format';
import { mailto, outreach } from '../logic/outreach';
import { hasRange, projectHref } from '../logic/project';
import { SEGMENT_LABEL, SEGMENTS, type Study } from '../logic/types';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';

const h2 = 'font-display text-[22px] leading-tight';

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Copies text and says so on the button for a moment. */
function useCopied() {
  const toast = useStore((s) => s.toast);
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async (what: string, text: string) => {
    if (!(await copyText(text))) {
      toast('Your browser blocked the copy. Select the text and copy it by hand.', 'error');
      return;
    }
    setCopied(what);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 1800);
  };
  return { copied, copy };
}

/** The Ask stage once a survey is out, closed, or the answers came from a file. */
export function AnswersView({ study }: { study: Study }) {
  const completeStudy = useStore((s) => s.completeStudy);
  const updateStudy = useStore((s) => s.updateStudy);
  const account = useCloud((s) => s.account);
  const most = useAnswerLimit(study);
  const usual = useStore((s) => s.settings.defaults.targetResponses);
  const [opening, setOpening] = useState(false);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const now = useNow(5000);
  const [importOpen, setImportOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const { copied, copy } = useCopied();

  const n = study.responses.length;
  const live = study.status === 'fielding';
  const survey = hasSurvey(study);
  const enough = n >= MIN_ANSWERS;
  /** Closed because the project reached the most answers its plan allows. */
  const full = !live && !!study.live && n >= most;
  const link = `${window.location.origin}/s/${study.slug}`;
  const recent = [...study.responses].reverse().slice(0, 10);
  const kind = study.sample ? 'simulated answers' : n === 1 ? 'answer' : 'answers';

  const title = live
    ? n === 0
      ? 'Your survey is ready to send'
      : `${num(n)} ${kind} so far`
    : survey
      ? `The survey closed with ${num(n)} ${kind}`
      : `${num(n)} ${n === 1 ? 'answer' : 'answers'} imported`;

  const close = async () => {
    if (study.live) {
      try {
        await publishStudy(study, 'completed');
      } catch {
        toast('The survey is still open. Check your connection and close it again.', 'error');
        return;
      }
    }
    completeStudy(study.id);
    toast(`Survey closed with ${num(n)} answers`);
  };

  const reopen = async () => {
    const plans = { label: 'See plans', href: `/settings/billing?project=${study.id}` };
    if (!account) {
      toast('Sign in to open this survey again.', 'error', { label: 'Sign in', href: '/signin' });
      return;
    }
    if (n >= most) {
      toast(`This project already has the ${num(most)} answers it can collect.`, 'error', plans);
      return;
    }
    const limit = liveLimit(account.effective, study.id);
    if (limit) {
      toast(limit, 'error', plans);
      return;
    }
    setOpening(true);
    try {
      const max = await publishStudy(study, 'fielding');
      const target = Math.min(max, n >= study.targetResponses ? Math.max(usual, n + MIN_ANSWERS) : study.targetResponses);
      updateStudy(study.id, { status: 'fielding', completedAt: undefined, targetResponses: target });
      toast(`The survey is open again, up to ${num(target)} answers. The link is the same.`);
    } catch {
      toast('The survey is still closed. Check your connection and try again.', 'error');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div>
      <section aria-live="polite">
        <h1 className="font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em] tabular">{title}</h1>
        <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-ink-2">
          {live && !enough && (
            <>
              Aim for {MIN_ANSWERS} or more people who could really buy this. {n > 0 && `${num(MIN_ANSWERS - n)} to go until Goldilocks recommends a price.`}
            </>
          )}
          {live && enough && `That is enough for a recommendation. More answers make it steadier. The survey closes by itself at ${num(study.targetResponses)}.${study.targetResponses < most ? ` To collect up to ${num(most)}, choose “Edit the survey”.` : ''}`}
          {full && `This project can collect ${num(most)} answers, so the survey closed by itself. `}
          {!live && enough && (hasRange(study) ? 'The range is ready.' : 'The answers do not form a clear range yet. Open the range to see why.')}
          {!live && !enough && `Goldilocks needs ${MIN_ANSWERS} answers to recommend a price. ${study.live ? 'Open the survey again, or import more from a file.' : 'Import more from a file.'}`}
        </p>
        <Progress n={n} target={survey ? study.targetResponses : Math.max(n, MIN_ANSWERS)} />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {enough || (!live && n > 0) ? (
            <Button variant="primary" size="lg" iconRight={<ArrowRight size={16} />} onClick={() => navigate(projectHref(study.id, 'range'))}>
              See the range
            </Button>
          ) : live ? (
            <Button variant="primary" size="lg" icon={copied === 'top' ? <Check size={16} /> : <Copy size={16} />} onClick={() => copy('top', link)}>
              {copied === 'top' ? 'Copied' : 'Copy the survey link'}
            </Button>
          ) : (
            <Button variant="primary" size="lg" icon={<FileUp size={16} />} onClick={() => setImportOpen(true)}>
              Import answers (CSV)
            </Button>
          )}
          {live && n > 0 && !enough && (
            <Button size="lg" onClick={() => navigate(projectHref(study.id, 'range'))}>
              See the early curves
            </Button>
          )}
        </div>
      </section>

      {live && (
        <section className="mt-12 grid gap-x-14 gap-y-8 border-t border-line-strong pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div>
            <h2 className={h2}>Your survey link</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
              {study.sample ? 'Try the survey yourself. Answers to the example are not saved.' : 'Anyone with the link can answer. No sign-up for them.'}
            </p>
            <div className="mt-4 flex h-12 items-center rounded-[10px] border border-line-strong bg-surface pr-1.5 pl-3.5">
              <span className="min-w-0 flex-1 truncate text-[15px]">{link.replace(/^https?:\/\//, '')}</span>
              <Button size="sm" icon={copied === 'link' ? <Check size={14} /> : <Copy size={14} />} onClick={() => copy('link', link)}>
                {copied === 'link' ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <a href={`/s/${study.slug}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-[15px] font-semibold text-pine underline underline-offset-4">
              See what buyers see <ExternalLink size={14} aria-hidden />
            </a>
          </div>
          <Messages key={`${study.id}-${study.product}-${study.about ?? ''}`} study={study} link={link} copied={copied} copy={copy} />
        </section>
      )}

      {(n > 0 || live) && (
        <section className="mt-12 grid gap-x-14 gap-y-10 border-t border-line-strong pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div>
            <h2 className={h2}>Who has answered</h2>
            <dl className="mt-4">
              {SEGMENTS.map((seg) => {
                const got = study.responses.filter((r) => r.segment === seg).length;
                const hoped = Math.round(study.targetResponses * study.segmentMix[seg]);
                return (
                  <div key={seg} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 text-[15px]">
                    <dt className="font-medium">{SEGMENT_LABEL[seg]}</dt>
                    <dd className="text-right tabular">
                      {num(got)}
                      {survey && live && <span className="text-muted"> of {num(hoped)} hoped for</span>}
                      {got >= MIN_ANSWERS && <span className="block text-[13px] text-muted">Enough for a price of its own</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <ul className="mt-6 flex flex-wrap gap-2">
              <li>
                <Button icon={<Pencil size={14} />} onClick={() => navigate(`${projectHref(study.id, 'ask')}?edit=1`)}>
                  {survey ? 'Edit the survey' : 'Edit the details'}
                </Button>
              </li>
              <li>
                <Button icon={<FileUp size={14} />} onClick={() => setImportOpen(true)}>
                  Import answers (CSV)
                </Button>
              </li>
              {live && n > 0 && (
                <li>
                  <Button onClick={() => setCloseOpen(true)}>Close the survey</Button>
                </li>
              )}
              {!live && study.live && !full && (
                <li>
                  <Button loading={opening} onClick={() => void reopen()}>
                    Open the survey again
                  </Button>
                </li>
              )}
            </ul>
            {full && (
              <p className="mt-4 text-[15px] text-ink-2">
                Want more answers?{' '}
                {study.team?.role === 'member' ? (
                  'Whoever started this project can raise the limit'
                ) : (
                  <Link to={`/settings/billing?project=${study.id}`} className="font-semibold text-pine underline underline-offset-4">
                    See how to collect more
                  </Link>
                )}
                . The survey link stays the same.
              </p>
            )}
            {study.launchedAt && survey && (
              <p className="mt-4 text-[14px] text-muted">
                Sent {relativeTime(study.launchedAt, now)}
                {!live && study.completedAt ? `, closed ${shortDate(study.completedAt)}` : ''}.
              </p>
            )}
          </div>

          <div className="min-w-0">
            <h2 className={h2}>Latest answers</h2>
            {recent.length === 0 ? (
              <p className="mt-4 border-y border-line py-6 text-[15px] leading-relaxed text-ink-2">
                None yet. New answers show up here within 15 seconds while Goldilocks is open. Most people answer on the day they get the message, so send it when they are at work.
              </p>
            ) : (
              <>
                <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Latest answers">
                  <table className="w-full min-w-[560px] text-[14.5px] tabular">
                    <thead>
                      <tr className="text-left text-[13px] text-muted">
                        <th scope="col" className="py-2 pr-4 font-medium">Company size</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Too cheap</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Cheap</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Expensive</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Too expensive</th>
                        <th scope="col" className="py-2 text-right font-medium">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence initial={false}>
                        {recent.map((r) => (
                          <motion.tr
                            key={r.id}
                            initial={{ backgroundColor: 'rgba(185,231,105,0.55)' }}
                            animate={{ backgroundColor: 'rgba(185,231,105,0)' }}
                            transition={{ duration: 1.6 }}
                            className="border-t border-line"
                          >
                            <td className="py-2.5 pr-4">{SEGMENT_LABEL[r.segment]}</td>
                            <td className="py-2.5 pr-4 text-right">{money(r.tooCheap, study.currency)}</td>
                            <td className="py-2.5 pr-4 text-right">{money(r.cheap, study.currency)}</td>
                            <td className="py-2.5 pr-4 text-right">{money(r.expensive, study.currency)}</td>
                            <td className="py-2.5 pr-4 text-right">{money(r.tooExpensive, study.currency)}</td>
                            <td className="py-2.5 text-right text-muted">
                              {now - new Date(r.submittedAt).getTime() < 3600_000 ? timeOfDay(r.submittedAt) : relativeTime(r.submittedAt, now)}
                              {r.source === 'import' && ' (file)'}
                            </td>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </div>
                {n > recent.length && (
                  <Link to={`${projectHref(study.id, 'range')}?method=1`} className="mt-3 inline-block text-[15px] font-semibold text-pine underline underline-offset-4">
                    See all {num(n)}
                  </Link>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <ImportCsvModal study={study} open={importOpen} onClose={() => setImportOpen(false)} />
      <ConfirmModal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        danger={false}
        confirmLabel="Close the survey"
        title="Close the survey now?"
        description={`The link stops taking answers, and the result uses the ${num(n)} you have.${enough ? '' : ` That is below ${MIN_ANSWERS}, so you will see the curves but no recommended price.`} You can still import answers from a file later.`}
        onConfirm={() => void close()}
      />
    </div>
  );
}

/** How far along the answers are, with a mark where a recommendation becomes possible. */
function Progress({ n, target }: { n: number; target: number }) {
  const max = Math.max(target, MIN_ANSWERS);
  const mark = (MIN_ANSWERS / max) * 100;
  return (
    <div className="mt-6 max-w-[620px]">
      <div className="relative h-3 rounded-[4px] bg-line" role="progressbar" aria-label="Answers" aria-valuenow={Math.min(n, max)} aria-valuemin={0} aria-valuemax={max}>
        <div className="absolute inset-y-0 left-0 rounded-[4px] bg-pine transition-[width] duration-500" style={{ width: `${Math.min(100, (n / max) * 100)}%` }} />
        {mark < 98 && <div className="absolute -top-1 -bottom-1 w-[2px] bg-ink" style={{ left: `${mark}%` }} />}
      </div>
      <div className="relative mt-2 h-5 text-[13px] text-muted tabular">
        {mark < 80 ? (
          <>
            <span className="absolute whitespace-nowrap" style={mark < 14 ? { left: 0 } : { left: `${mark}%`, transform: 'translateX(-50%)' }}>
              {MIN_ANSWERS} for a price
            </span>
            <span className="absolute right-0">{num(max)}</span>
          </>
        ) : (
          <span className="absolute right-0">{MIN_ANSWERS} for a price</span>
        )}
      </div>
    </div>
  );
}

function Messages({ study, link, copied, copy }: { study: Study; link: string; copied: string | null; copy: (what: string, text: string) => Promise<void> }) {
  const start = outreach({ product: study.product, about: study.about, link });
  const [kind, setKind] = useState<'email' | 'linkedin'>('email');
  const [email, setEmail] = useState(start.email);
  const [linkedin, setLinkedin] = useState(start.linkedin);
  const text = kind === 'email' ? email : linkedin;
  return (
    <div className="min-w-0">
      <h2 className={h2}>A message you can send with it</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">Write to people you know, one at a time. Personal messages get far more answers than a post.</p>
      <div className="mt-4 rounded-[10px] border border-line-strong bg-surface">
        <div role="group" aria-label="Kind of message" className="flex gap-6 border-b border-line px-4">
          {(['email', 'linkedin'] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)} className={`-mb-px min-h-12 border-b-2 text-[15px] font-semibold ${kind === k ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              {k === 'email' ? 'Email' : 'LinkedIn'}
            </button>
          ))}
        </div>
        <div className="p-4">
          {kind === 'email' && (
            <p className="mb-3 text-[15px]">
              <span className="text-muted">Subject:</span> {start.subject}
            </p>
          )}
          <Textarea
            aria-label={kind === 'email' ? 'Email text' : 'LinkedIn message'}
            rows={kind === 'email' ? 12 : 6}
            className="border-0 px-0 py-0 text-[15px] leading-relaxed focus:ring-0"
            value={text}
            onChange={(e) => (kind === 'email' ? setEmail(e.target.value) : setLinkedin(e.target.value))}
          />
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="primary" icon={copied === kind ? <Check size={14} /> : <Copy size={14} />} onClick={() => copy(kind, text)}>
              {copied === kind ? 'Copied' : 'Copy the message'}
            </Button>
            {kind === 'email' && (
              <a href={mailto({ ...start, email })} className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-line-strong px-3.5 text-[14px] font-semibold hover:border-ink">
                <Mail size={14} aria-hidden /> Open in my email app
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
