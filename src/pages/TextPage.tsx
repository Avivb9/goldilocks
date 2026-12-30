import { AlertTriangle, ArrowLeft, Check, Copy, Printer, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Markdown } from '../components/text';
import { Button, ConfirmModal, Segmented, Textarea } from '../components/ui';
import { authHeader, useCloud } from '../lib/cloud';
import { useLocked } from '../lib/payments';
import { problemText } from '../lib/problem';
import { copyFormatted } from '../lib/copy';
import { aiMemoToMarkdown, buildAiMemoInputs, checkGrounding, type Grounding } from '../logic/aiMemo';
import { num, relativeTime, shortDate } from '../logic/format';
import { memoToHtml, memoToText } from '../logic/memoFormat';
import { projectHref } from '../logic/project';
import { recommendationToMarkdown } from '../logic/recommendation';
import { useStore } from '../store/useStore';
import { NotFoundPage } from './NotFoundPage';
import { useRecommendation } from './RecommendationPage';

/** The AI writer needs a key on the server. Without one its button could only fail, so it stays hidden. */
function useAiWriter() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    fetch('/api/memo')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setAvailable(d?.available === true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return available;
}

/** A recommendation someone took over as their own text. */
export function TextPage() {
  const { textId } = useParams();
  const memo = useStore((s) => s.memos.find((m) => m.id === textId));
  const study = useStore((s) => s.studies.find((x) => x.id === memo?.studyId));
  const updateMemo = useStore((s) => s.updateMemo);
  const deleteMemo = useStore((s) => s.deleteMemo);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const r = useRecommendation(study);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [deleting, setDeleting] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const canWrite = useAiWriter();
  const team = useCloud((s) => (s.account?.effective ?? 'free') !== 'free');
  const locked = useLocked(study);
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [grounding, setGrounding] = useState<Grounding | null>(null);

  if (!memo) return <NotFoundPage what="text" />;
  const back = study ? projectHref(study.id, 'recommendation') : '/projects';

  const copy = async () => {
    if (!(await copyFormatted(memoToHtml(memo.content), memoToText(memo.content)))) {
      toast('Your browser blocked the copy. Choose Edit, then select the text and copy it from there.', 'error');
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };
  const print = () => {
    setMode('view');
    setTimeout(() => window.print(), 60);
  };
  const rebuild = () => {
    if (!study || !r) return;
    updateMemo(memo.id, { title: r.title, content: recommendationToMarkdown(r, study.rec?.note) });
    setGrounding(null);
    setProblem(null);
    toast('The text now matches the latest answers');
  };
  const rewrite = async () => {
    if (!study || !r) return;
    setWriting(true);
    setProblem(null);
    setGrounding(null);
    try {
      const inputs = buildAiMemoInputs(study, r);
      const res = await fetch('/api/memo', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ inputs }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.memo) throw new Error(payload?.error ?? 'The writer could not be reached. Your text has not changed. Try again in a minute.');
      updateMemo(memo.id, { content: aiMemoToMarkdown(payload.memo, inputs) });
      setGrounding(checkGrounding(payload.memo, inputs));
      setMode('view');
    } catch (err) {
      setProblem(problemText(err, 'The writer could not be reached. Your text has not changed. Try again in a minute.'));
    } finally {
      setWriting(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2.5 no-print">
        <Link to={back} className="mr-auto inline-flex min-h-10 items-center gap-1.5 text-[14px] font-semibold text-pine underline-offset-4 hover:underline">
          <ArrowLeft size={15} aria-hidden /> {study ? 'Back to the recommendation' : 'Back to projects'}
        </Link>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'edit', label: 'Edit' },
            { value: 'view', label: 'Preview' },
          ]}
        />
        <Button size="lg" icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copy} disabled={writing}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button size="lg" variant="primary" icon={<Printer size={16} />} onClick={print} disabled={writing}>
          Print or save as PDF
        </Button>
      </div>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_260px] print:block">
        <div className="print-area min-w-0 rounded-[10px] border border-line bg-surface p-5 sm:p-8 md:p-10">
          {writing ? (
            <div role="status" className="py-10 text-[16px] text-ink-2">
              Rewriting the text from your numbers. This takes about 15 seconds.
            </div>
          ) : mode === 'edit' ? (
            <>
              <h1 className="font-display text-[24px] leading-tight">Edit the text</h1>
              <p id="text-help" className="mt-1.5 mb-4 flex flex-wrap justify-between gap-x-4 text-[14px] text-muted">
                <span>Saved as you type. # makes a heading, ** makes bold.</span>
                <span className="tabular">{num(memo.content.split(/\s+/).filter(Boolean).length)} words</span>
              </p>
              <Textarea aria-label="Recommendation text" aria-describedby="text-help" value={memo.content} onChange={(e) => updateMemo(memo.id, { content: e.target.value })} className="min-h-[62vh] text-[15px] leading-relaxed" />
            </>
          ) : (
            <Markdown source={memo.content} />
          )}
        </div>

        <aside className="space-y-7 text-[14.5px] leading-relaxed text-ink-2 no-print">
          <section>
            <h2 className="text-[16px] font-semibold text-ink">Your own version</h2>
            <p className="mt-1.5">This text no longer follows the project. If new answers come in, its numbers stay as they are.</p>
            <p className="mt-2 text-[13.5px] text-muted">
              {memo.author && `By ${memo.author}. `}Started {shortDate(memo.createdAt)}, edited {relativeTime(memo.updatedAt)}.
            </p>
          </section>
          {(canWrite || problem || grounding) && study && r && (
            <section className="border-t border-line pt-6">
              <h2 className="text-[16px] font-semibold text-ink">Rewrite it with AI</h2>
              <p className="mt-1.5">Uses only the numbers in this project, then checks every number it wrote against them.</p>
              {team ? (
                <Button className="mt-3" icon={<Sparkles size={15} />} onClick={rewrite} loading={writing} disabled={writing}>
                  Rewrite the text
                </Button>
              ) : (
                <p className="mt-2">
                  It comes with the Team plan.{' '}
                  <Link to="/settings/billing" className="font-semibold text-pine underline underline-offset-4">
                    See the plan
                  </Link>
                </p>
              )}
              {problem && (
                <p role="alert" className="mt-3 text-dear-deep">
                  {problem}
                </p>
              )}
              {grounding && (
                <p role="status" className="mt-3 flex items-start gap-2">
                  {grounding.untraced.length ? <AlertTriangle size={17} className="mt-0.5 shrink-0 text-dear" aria-hidden /> : <ShieldCheck size={17} className="mt-0.5 shrink-0 text-pine" aria-hidden />}
                  <span>
                    {num(grounding.traced)} of {num(grounding.total)} numbers match your project.
                    {grounding.untraced.length > 0 && ` Check these before you send it: ${grounding.untraced.map((h) => h.text).join(', ')}.`}
                  </span>
                </p>
              )}
            </section>
          )}
          <section className="flex flex-col items-start gap-1 border-t border-line pt-5">
            {study && r && !locked && (
              <Button variant="ghost" className="-ml-3" icon={<RefreshCw size={15} />} onClick={() => setRebuilding(true)}>
                Start over from the latest numbers
              </Button>
            )}
            <Button variant="ghost" className="-ml-3" icon={<Trash2 size={15} />} onClick={() => setDeleting(true)}>
              Delete this text
            </Button>
          </section>
        </aside>
      </div>

      <ConfirmModal
        open={rebuilding}
        onClose={() => setRebuilding(false)}
        danger={false}
        confirmLabel="Replace my text"
        title="Start over from the latest numbers?"
        description="This replaces everything you wrote here with the project’s current recommendation."
        onConfirm={rebuild}
      />
      <ConfirmModal
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this text?"
        description={`It can’t be undone.${study ? ' The project and its recommendation stay.' : ''}`}
        confirmLabel="Delete text"
        onConfirm={() => {
          deleteMemo(memo.id);
          navigate(back, { replace: true });
        }}
      />
    </div>
  );
}
