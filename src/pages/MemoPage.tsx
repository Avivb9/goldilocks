import { authHeader } from '../lib/cloud';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, Copy, Download, Eye, Pencil, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Markdown, useStreamingText } from '../components/text';
import { Avatar, Badge, Button, Card, ConfirmModal, Menu, Textarea } from '../components/ui';
import { aiMemoToMarkdown, buildAiMemoInputs, checkGrounding, type Grounding } from '../logic/aiMemo';
import { simulate } from '../logic/choiceModel';
import { money, num, pct, relChange, relativeTime, shortDate, signedPct } from '../logic/format';
import { useAuthor } from '../lib/author';
import { generateMemo } from '../logic/memo';
import { computeVW, trimOutliers } from '../logic/vanWestendorp';
import { useBaseline, useStore } from '../store/useStore';
import { NotFoundPage } from './NotFoundPage';

export function MemoPage() {
  const { id } = useParams();
  const memo = useStore((s) => s.memos.find((m) => m.id === id));
  const fresh = useStore((s) => s.freshMemoId === id);
  const clearFresh = useStore((s) => s.clearFresh);
  const updateMemo = useStore((s) => s.updateMemo);
  const deleteMemo = useStore((s) => s.deleteMemo);
  const scenarios = useStore((s) => s.scenarios);
  const studies = useStore((s) => s.studies);
  const toast = useStore((s) => s.toast);
  const baseline = useBaseline();
  const author = useAuthor();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [streamKey, setStreamKey] = useState(0);
  const [streaming, setStreaming] = useState(fresh);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [grounding, setGrounding] = useState<Grounding | null>(null);
  // The AI writer needs a key on the server. Without one, the button would only fail, so it stays hidden.
  const [aiAvailable, setAiAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    fetch('/api/memo')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setAiAvailable(d?.available === true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const stream = useStreamingText(memo?.content ?? '', { key: `${id}-${streamKey}`, enabled: streaming, delay: 500, cps: 1400 });
  // Only finish once this run has actually started; the previous run's "done" can linger for one render.
  const started = useRef(false);
  useEffect(() => {
    if (!streaming) return;
    if (stream.phase !== 'done') started.current = true;
    else if (started.current) {
      started.current = false;
      setStreaming(false);
      clearFresh();
    }
  }, [streaming, stream.phase, clearFresh]);

  const scenario = scenarios.find((s) => s.id === memo?.scenarioId);
  const study = studies.find((s) => s.id === memo?.studyId);
  const facts = useMemo(() => {
    if (!scenario || !study) return null;
    const b = simulate(baseline.tiers, baseline.assumptions);
    const r = simulate(scenario.tiers, scenario.assumptions, undefined, b.choices, baseline.tiers);
    const vw = computeVW(trimOutliers(study.responses).kept);
    return { b, r, vw };
  }, [scenario, study, baseline]);

  if (!memo) return <NotFoundPage what="memo" />;

  const copyMd = async () => {
    try {
      await navigator.clipboard.writeText(memo.content);
      toast('Memo copied as markdown');
    } catch {
      toast('Your browser blocked the copy. Open Edit, select the text and copy it from there.', 'error');
    }
  };
  const generateWithAi = async () => {
    if (!scenario || !study) {
      toast("This memo's scenario or study was deleted, so there's nothing to write from.", 'error');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    setGrounding(null);
    try {
      const aiInputs = buildAiMemoInputs({ scenario, baseline, study });
      const res = await fetch('/api/memo', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ inputs: aiInputs }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.memo) {
        throw new Error(payload?.error ?? 'The memo writer could not be reached.');
      }
      updateMemo(memo.id, { content: aiMemoToMarkdown(payload.memo, aiInputs) });
      setGrounding(checkGrounding(payload.memo, aiInputs));
      setMode('view');
      setStreaming(true);
      setStreamKey((k) => k + 1);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The memo writer could not be reached.';
      setAiError(message);
      toast(message, 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const regenerate = () => {
    if (!scenario || !study) {
      toast("The memo's scenario or study was deleted, so it can't be regenerated.", 'error');
      return;
    }
    updateMemo(memo.id, { content: generateMemo({ scenario, baseline, study, author }), title: `${scenario.name}: pricing recommendation` });
    setGrounding(null);
    setAiError(null);
    setMode('view');
    setStreaming(true);
    setStreamKey((k) => k + 1);
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <button onClick={() => navigate('/memos')} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
          <ArrowLeft size={14} /> Memos
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[10px] bg-sunken p-0.5 ring-1 ring-line">
            {(['view', 'edit'] as const).map((m) => (
              <button
                key={m}
                disabled={streaming}
                onClick={() => setMode(m)}
                className={clsx('flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[13px] font-medium disabled:opacity-50', mode === m ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink')}
              >
                {m === 'view' ? <Eye size={14} /> : <Pencil size={13} />} {m === 'view' ? 'Preview' : 'Edit'}
              </button>
            ))}
          </div>
          {aiAvailable && <Button
            icon={<Sparkles size={14} className={aiLoading ? '' : 'text-brand-700'} />}
            onClick={generateWithAi}
            loading={aiLoading}
            disabled={streaming || aiLoading}
          >
            {aiLoading ? 'Writing memo…' : 'Generate AI memo'}
          </Button>}
          <Button icon={<Copy size={14} />} onClick={copyMd} disabled={streaming || aiLoading}>
            Copy as markdown
          </Button>
          <Button variant="primary" icon={<Download size={14} />} disabled={streaming} onClick={() => { setMode('view'); setTimeout(() => window.print(), 60); }}>
            Download PDF
          </Button>
          <Menu
            trigger={({ toggle }) => (
              <Button onClick={toggle} aria-label="More memo actions" className="w-9 px-0">
                ···
              </Button>
            )}
            items={[
              { label: 'Regenerate from sources', icon: <RefreshCw size={14} />, onSelect: () => setRegenOpen(true) },
              { label: 'Delete memo', icon: <Trash2 size={14} />, danger: true, onSelect: () => setDeleteOpen(true) },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card className="print-area min-w-0 p-8 md:p-10">
          {mode === 'edit' ? (
            <div>
              <div className="mb-2 flex items-center justify-between text-[12px] text-muted">
                <span>Markdown · changes save automatically</span>
                <span>{num(memo.content.split(/\s+/).length)} words</span>
              </div>
              <Textarea
                value={memo.content}
                onChange={(e) => updateMemo(memo.id, { content: e.target.value })}
                className="min-h-[70vh] font-mono text-[13px] leading-relaxed"
              />
            </div>
          ) : stream.phase === 'thinking' ? (
            <div className="space-y-3">
              <div className="skeleton h-8 w-3/4" />
              <div className="skeleton h-3.5 w-1/2" />
              <div className="skeleton mt-6 h-3.5 w-full" />
              <div className="skeleton h-3.5 w-11/12" />
              <div className="skeleton h-3.5 w-4/5" />
            </div>
          ) : (
            <Markdown source={streaming ? stream.shown : memo.content} caret={streaming} />
          )}
        </Card>

        <aside className="space-y-4 no-print">
          {(grounding || aiError || aiLoading) && (
            <Card>
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted">
                <Sparkles size={13} className="text-brand-600" /> AI memo
              </div>
              {aiLoading && <div className="mt-2 text-[13px] text-muted">Writing from {num(buildAiMemoInputs({ scenario: scenario!, baseline, study: study! }).figures.length)} computed figures…</div>}
              {!aiLoading && aiError && <div className="mt-2 text-[13px] text-dear-deep">{aiError}</div>}
              {!aiLoading && grounding && (
                <>
                  <div
                    className={clsx(
                      'mt-2 flex items-center gap-2 rounded-[10px] px-3 py-2 text-[13px] font-medium ring-1 ring-inset',
                      grounding.untraced.length === 0
                        ? 'bg-brand-50 text-brand-800 ring-brand-200'
                        : 'bg-dear-wash text-dear-deep ring-dear-line',
                    )}
                  >
                    {grounding.untraced.length === 0 ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}
                    {grounding.untraced.length === 0 ? '✓ ' : ''}
                    {num(grounding.traced)}/{num(grounding.total)} numbers traced to your data
                  </div>
                  {grounding.untraced.length > 0 && (
                    <div className="mt-2 text-[12.5px] text-muted">
                      Not found in the inputs:{' '}
                      {grounding.untraced.map((h, i) => (
                        <span key={h.text + i}>
                          {i > 0 && ', '}
                          <mark className="rounded bg-dear-wash px-1 font-medium text-dear-deep">{h.text}</mark>
                        </span>
                      ))}
                      . Check these before sending the memo.
                    </div>
                  )}
                  <p className="mt-2 text-[12px] text-faint">
                    Every number in the memo is matched against the figures Goldilocks computed from this study and scenario.
                  </p>
                </>
              )}
            </Card>
          )}
          <Card>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-muted">Written by</span>
              {streaming && <span className="text-[12px] text-brand-700">Writing…</span>}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
              <Avatar name={memo.author || 'You'} size={22} /> {memo.author || 'You'}
            </div>
            <div className="mt-2 text-[12px] text-faint">
              Created {shortDate(memo.createdAt)} · edited {relativeTime(memo.updatedAt)}
            </div>
          </Card>
          <Card>
            <div className="text-[12px] font-medium text-muted">Sources</div>
            {scenario ? (
              <Link to="/scenarios" className="mt-2 block rounded-[10px] border border-line p-3 hover:border-line-strong">
                <div className="text-[11px] text-faint">Scenario</div>
                <div className="text-[13px] font-medium text-ink">{scenario.name}</div>
                {facts && (
                  <div className="mt-1.5 grid grid-cols-2 gap-1 text-[12px] tabular">
                    <span className="text-muted">MRR</span>
                    <span className="text-right font-medium">
                      {money(facts.r.mrr)} <span className={facts.r.mrr >= facts.b.mrr ? 'text-brand-700' : 'text-dear-deep'}>{signedPct(relChange(facts.r.mrr, facts.b.mrr), 1)}</span>
                    </span>
                    <span className="text-muted">Conversion</span>
                    <span className="text-right font-medium">{pct(facts.r.conversion)}</span>
                  </div>
                )}
              </Link>
            ) : (
              <div className="mt-2 text-[12.5px] text-muted">Scenario was deleted.</div>
            )}
            {study ? (
              <Link to={`/studies/${study.id}/analysis`} className="mt-2 block rounded-[10px] border border-line p-3 hover:border-line-strong">
                <div className="flex items-center justify-between text-[11px] text-faint">
                  Study {study.sample && <Badge tone="gray">Sample data</Badge>}
                </div>
                <div className="text-[13px] font-medium text-ink">{study.name}</div>
                {facts && (
                  <div className="mt-1.5 text-[12px] text-muted tabular">
                    Accepted range {money(facts.vw.pmc)}–{money(facts.vw.pme)} · {num(facts.vw.n)} answers
                  </div>
                )}
              </Link>
            ) : (
              <div className="mt-2 text-[12.5px] text-muted">Study was deleted.</div>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmModal
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        danger={false}
        confirmLabel="Regenerate"
        title="Regenerate this memo?"
        description="Rebuilds the memo from the current scenario and study numbers. Manual edits will be replaced."
        onConfirm={regenerate}
      />
      <ConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this memo?"
        description="This can't be undone."
        onConfirm={() => {
          deleteMemo(memo.id);
          toast('Memo deleted');
          navigate('/memos');
        }}
      />
    </div>
  );
}
