import clsx from 'clsx';
import { Check, MessageSquarePlus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { problemText } from '../lib/problem';
import { COMMENT_MAX } from '../lib/shares';
import { relativeTime } from '../logic/format';
import type { Comment, Thread } from '../logic/sharedPage';
import { useStore } from '../store/useStore';
import { Button, FieldError, Input, Label, Textarea } from './ui';

export interface CommentActions {
  /** The name to sign with, when it is known. */
  name: string;
  /** Missing when the link is closed. */
  answer?: (to: Comment, name: string, body: string) => Promise<void>;
  canRemove: (c: Comment) => boolean;
  remove: (c: Comment) => Promise<void>;
  /** Only for people who work on the project. */
  settle?: (c: Comment, done: boolean) => Promise<void>;
}

const act = 'min-h-8 text-[14px] font-semibold text-pine underline-offset-4 hover:underline';

/** A name and a comment. What was typed stays until it has really been sent. */
export function WriteComment({ label, name: known, send, onClose }: { label: string; name: string; send: (name: string, body: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(known);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const long = body.trim().length > COMMENT_MAX;
  useEffect(() => {
    // Straight to the first thing that is still empty.
    form.current?.querySelector<HTMLElement>(known ? 'textarea' : 'input')?.focus();
  }, [known]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    if (busy) return;
    if (!name.trim() || !body.trim() || long) {
      form.current?.querySelector<HTMLElement>(name.trim() ? 'textarea' : 'input')?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await send(name.trim(), body.trim());
      onClose();
    } catch (err) {
      setProblem(problemText(err, 'Your comment was not sent. Check your connection and try again.'));
      setBusy(false);
    }
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !body.trim()) onClose();
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void submit();
  };

  return (
    <form ref={form} onSubmit={submit} onKeyDown={keys} className="mt-3 max-w-[56ch] space-y-3 rounded-[10px] border border-line-strong bg-surface p-4 no-print">
      <div>
        <Label htmlFor={`${id}-name`}>Your name</Label>
        <Input id={`${id}-name`} value={name} maxLength={60} autoComplete="name" invalid={tried && !name.trim()} onChange={(e) => setName(e.target.value)} className="h-11 text-[15px]" />
        <FieldError>{tried && !name.trim() ? 'Add your name, so people know who is asking.' : undefined}</FieldError>
      </div>
      <div>
        <Label htmlFor={`${id}-body`}>{label}</Label>
        <Textarea id={`${id}-body`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className="text-[15px]" />
        <FieldError>{long ? `Keep it under ${COMMENT_MAX} characters. This is ${body.trim().length}.` : tried && !body.trim() ? 'Write something first.' : undefined}</FieldError>
      </div>
      {problem && (
        <p role="alert" className="rounded-[10px] bg-dear-wash p-3 text-[14px] text-dear-deep ring-1 ring-dear-line">
          {problem}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={busy}>
          Send
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Everything said about one line. Finished exchanges fold away. */
export function ThreadBox({ thread, actions, quote }: { thread: Thread; actions: CommentActions; quote?: boolean }) {
  const [open, setOpen] = useState(!thread.done);
  const [answering, setAnswering] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useStore((s) => s.toast);
  const first = thread.comments[0];
  const last = thread.comments[thread.comments.length - 1];
  const box = useRef<HTMLDivElement>(null);
  const closed = useRef<HTMLButtonElement>(null);
  // Folding or unfolding replaces the button that was pressed, so the keyboard moves to what took its place.
  const moved = useRef(false);
  const fold = (next: boolean) => {
    moved.current = true;
    setOpen(next);
  };
  useEffect(() => setOpen(!thread.done), [thread.done]);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (open) box.current?.focus();
    else closed.current?.focus();
  }, [open]);

  const run = async (what: () => Promise<void>, problem: string) => {
    setBusy(true);
    try {
      await what();
    } catch {
      toast(problem, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button ref={closed} type="button" aria-expanded={false} onClick={() => fold(true)} className="mt-2 flex min-h-8 max-w-full items-center gap-2 text-left text-[14px] text-muted hover:text-ink no-print">
        <Check size={14} aria-hidden className="shrink-0" />
        <span className="truncate">
          Done: {first.name}, “{first.body}”
        </span>
      </button>
    );

  return (
    <div ref={box} tabIndex={-1} data-thread={thread.done ? 'done' : 'open'} className="mt-3 max-w-[56ch] rounded-[10px] bg-sunken/70 p-4 text-[15px] leading-relaxed text-ink no-print">
      {quote && <p className="mb-3 line-clamp-3 border-b border-line-strong pb-3 text-[14px] text-muted">The line used to say: “{thread.quote}”</p>}
      <ul className="space-y-3.5">
        {thread.comments.map((c) => (
          <li key={c.id}>
            <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
              <span className="font-semibold">{c.name}</span>
              {c.byOwner && <span className="text-muted">works on this project</span>}
              <span className="text-muted">{relativeTime(c.at)}</span>
              {actions.canRemove(c) && (
                <button type="button" disabled={busy} onClick={() => void run(() => actions.remove(c), 'The comment is still here. Check your connection and try again.')} className="-my-1.5 ml-auto min-h-8 text-[13.5px] text-muted underline-offset-4 hover:text-ink hover:underline">
                  Delete<span className="sr-only"> the comment by {c.name}</span>
                </button>
              )}
            </div>
            <p className="mt-0.5 whitespace-pre-line wrap-anywhere text-ink-2">{c.body}</p>
          </li>
        ))}
      </ul>
      {answering && actions.answer ? (
        <WriteComment label="Your answer" name={actions.name} send={(name, body) => actions.answer!(last, name, body)} onClose={() => setAnswering(false)} />
      ) : (
        <div className="mt-2 flex flex-wrap gap-x-5">
          {actions.answer && (
            <button type="button" className={act} onClick={() => setAnswering(true)}>
              Answer
            </button>
          )}
          {actions.settle && (
            <button type="button" disabled={busy} className={act} onClick={() => {
                moved.current = !thread.done;
                void run(() => actions.settle!(first, !thread.done), 'That was not saved. Check your connection and try again.');
              }}>
              {thread.done ? 'Open again' : 'Mark as done'}
            </button>
          )}
          {thread.done && (
            <button type="button" className={act} onClick={() => fold(false)}>
              Hide
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Under one line of the shared page: a way to comment on it, and what was said so far. */
export function LineComments({ threads, actions, start }: { threads: Thread[]; actions: CommentActions; start: (name: string, body: string) => Promise<void> }) {
  const [writing, setWriting] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setWriting(false);
    window.setTimeout(() => button.current?.focus(), 0);
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={writing}
        onClick={() => setWriting((v) => !v)}
        className={clsx(
          'ml-1.5 inline-flex h-7 items-center pointer-coarse:h-9 pointer-coarse:px-2.5 gap-1.5 rounded-[8px] px-1.5 align-middle text-[14px] leading-none font-semibold whitespace-nowrap text-pine no-print hover:underline underline-offset-4',
          // Room to the right of the text on wide screens; at the end of the sentence otherwise.
          'lg:absolute lg:top-0 lg:left-full lg:ml-3',
        )}
      >
        <MessageSquarePlus size={16} aria-hidden className={clsx('transition-colors', !writing && 'text-muted group-hover/line:text-pine group-focus-within/line:text-pine')} />
        <span className={clsx('max-lg:sr-only', !writing && 'opacity-0 group-hover/line:opacity-100 group-focus-within/line:opacity-100')}>
          Comment<span className="sr-only"> on this line</span>
        </span>
      </button>
      {threads.map((t) => (
        <ThreadBox key={t.comments[0].id} thread={t} actions={actions} />
      ))}
      {writing && <WriteComment label="Your comment" name={actions.name} send={start} onClose={close} />}
    </>
  );
}

/** Comments whose line is no longer on the page. */
export function EarlierComments({ threads, actions }: { threads: Thread[]; actions: CommentActions }) {
  if (!threads.length) return null;
  return (
    <section className="mt-8 no-print">
      <h2 className="font-display text-[20px] leading-tight">Comments on an earlier version</h2>
      <p className="mt-1 text-[14.5px] text-muted">The page has changed since these were written.</p>
      {threads.map((t) => (
        <ThreadBox key={t.comments[0].id} thread={t} actions={actions} quote />
      ))}
    </section>
  );
}
