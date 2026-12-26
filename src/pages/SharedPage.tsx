import { Loader2, MessageSquarePlus, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EarlierComments, LineComments, type CommentActions } from '../components/comments';
import { LogoMark } from '../components/Logo';
import { RecommendationDoc } from '../components/RecommendationDoc';
import { Toaster } from '../components/Toaster';
import { Button } from '../components/ui';
import { useAuthor } from '../lib/author';
import { deleteComment, openPage, reader, sendComment, setCommentDone, type OpenPage } from '../lib/shares';
import { projectHref } from '../logic/project';
import { linesOf, placeThreads, threadsOf } from '../logic/sharedPage';
import { useStore } from '../store/useStore';

function Shell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="print-shell min-h-screen bg-canvas px-4 pb-14 md:px-8">
      <div className="mx-auto max-w-[1060px]">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 no-print">
          <Link to="/" className="flex items-center gap-2.5 text-[15px] font-semibold" aria-label="Goldilocks, home page">
            <LogoMark size={26} /> Goldilocks
          </Link>
          {actions}
        </header>
        <main>{children}</main>
      </div>
      <Toaster />
    </div>
  );
}

function Message({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <Shell>
      <div className="mx-auto mt-[12vh] max-w-lg rounded-[10px] border border-line bg-surface p-8">
        <h1 className="font-display text-[24px] leading-tight">{title}</h1>
        <p className="mt-2 text-[15.5px] leading-relaxed text-ink-2">{body}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </Shell>
  );
}

/** A recommendation someone shared. Whoever has the link reads it here and can comment, with no account. */
export function SharedPage() {
  const { slug = '' } = useParams();
  const [page, setPage] = useState<OpenPage | 'unreadable' | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const toast = useStore((s) => s.toast);
  const author = useAuthor();
  const loaded = useRef(false);

  const load = useCallback(async () => {
    try {
      const next = await openPage(slug);
      loaded.current = true;
      setFailed(false);
      setPage(next);
    } catch {
      // A lost connection is not a closed link. What is already on the screen stays.
      if (!loaded.current) setFailed(true);
    }
  }, [slug]);
  useEffect(() => {
    loaded.current = false;
    setPage(undefined);
    void load();
    // Someone may have answered while this tab was in the background. Not while a comment is being written, or the line could move.
    const again = () => document.visibilityState === 'visible' && !document.querySelector('main form') && void load();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [load]);

  const open = page && page !== 'unreadable' ? page : null;
  useEffect(() => {
    document.title = open ? `${open.view.r.title} | ${open.view.from || 'Goldilocks'}` : 'Shared recommendation | Goldilocks';
  }, [open]);
  // Whoever has the link may read this. Search engines should not list it.
  useEffect(() => {
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.append(tag);
    return () => tag.remove();
  }, []);

  const placed = useMemo(() => (open ? placeThreads(threadsOf(open.comments), linesOf(open.view.r)) : { at: {}, rest: [] }), [open]);

  if (failed)
    return (
      <Message
        title="The page didn’t load"
        body="The link may be fine. Check your connection and try again."
        action={
          <Button variant="primary" onClick={() => { setFailed(false); void load(); }}>
            Try again
          </Button>
        }
      />
    );
  if (page === undefined)
    return (
      <Shell>
        <p role="status" className="flex items-center justify-center gap-2 py-24 text-[15px] text-muted">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Loading the recommendation…
        </p>
      </Shell>
    );
  if (page === 'unreadable') return <Message title="This page needs an update" body="It was shared from an older version. Ask the person who sent it to open the project and choose Update the shared page." />;
  if (!open) return <Message title="This link doesn’t open a page" body="The person who shared it may have stopped sharing, or part of the link is missing. Ask them for a new one." />;

  const add = (to: { line: string } | { answer: number }) => async (name: string, body: string) => {
    const c = await sendComment(slug, to, name, body);
    setPage((p) => (p && p !== 'unreadable' ? { ...p, comments: [...p.comments, c] } : p));
    toast('Comment sent. Everyone with the link can read it.');
  };
  const me = reader();
  const actions: CommentActions = {
    name: me.name || author,
    answer: (to, name, body) => add({ answer: to.id })(name, body),
    canRemove: (c) => !!open.studyId || me.wrote.includes(c.id),
    remove: async (c) => {
      await deleteComment(c.id);
      setPage({ ...open, comments: open.comments.filter((x) => x.id !== c.id) });
    },
    settle: open.studyId
      ? async (c, done) => {
          await setCommentDone(c.id, done);
          await load();
        }
      : undefined,
  };

  return (
    <Shell
      actions={
        <div className="flex items-center gap-2.5">
          {open.studyId && (
            <Link to={projectHref(open.studyId, 'recommendation')} className="press inline-flex h-9 items-center rounded-[10px] px-3 text-sm font-semibold text-pine underline underline-offset-4">
              Open the project
            </Link>
          )}
          <Button icon={<Printer size={15} />} onClick={() => window.print()}>
            <span>
              Print<span className="max-sm:hidden"> or save as PDF</span>
            </span>
          </Button>
        </div>
      }
    >
      <p className="mb-4 text-[15px] leading-relaxed text-ink-2 no-print">
        Choose an underlined number to see where it came from, or the sign <MessageSquarePlus size={15} aria-label="Comment" className="inline align-[-2px]" /> beside a line to comment on it. You need no account.
      </p>
      <RecommendationDoc view={open.view} extras={(id) => <LineComments threads={placed.at[id] ?? []} actions={actions} start={add({ line: id })} />} />
      <EarlierComments threads={placed.rest} actions={actions} />
      <p className="mt-8 text-[14.5px] text-muted no-print">
        Made with Goldilocks, which finds the range of prices buyers accept from four survey questions.{' '}
        <Link to="/" className="font-semibold text-pine underline underline-offset-4">
          See how it works
        </Link>
      </p>
    </Shell>
  );
}
