import { Check, Copy, ExternalLink, Link2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { copyText } from '../lib/copy';
import { problemText } from '../lib/problem';
import { rememberReturn } from '../lib/returnTo';
import { sharedUrl, sharePage, unsharePage, type Shared } from '../lib/shares';
import { num, relativeTime } from '../logic/format';
import { projectHref } from '../logic/project';
import type { SharedPage } from '../logic/sharedPage';
import { useStore } from '../store/useStore';
import { Button, ConfirmModal, IconButton, Input, Modal } from './ui';

/** Copies a link and says so on the button for a moment. */
function useCopied(url: string) {
  const [copied, setCopied] = useState(false);
  const toast = useStore((s) => s.toast);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    if (!(await copyText(url))) {
      toast('Your browser blocked the copy. Select the link and copy it by hand.', 'error');
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };
  return { copied, copy };
}

const LinkText = ({ url, id }: { url: string; id: string }) => <Input id={id} aria-label="Link" readOnly value={url} onFocus={(e) => e.target.select()} className="h-11 min-w-0 text-[14px]" />;

/** The next step for a page that is already shared: send the link to someone. */
export function CopyLink({ url, children = 'Copy the link' }: { url: string; children?: string }) {
  const { copied, copy } = useCopied(url);
  return (
    <Button variant="primary" size="lg" icon={copied ? <Check size={16} /> : <Link2 size={16} />} onClick={copy}>
      {copied ? 'Copied' : children}
    </Button>
  );
}

/** A link people can select, with a button that copies it. */
export function LinkField({ url, id }: { url: string; id: string }) {
  const { copied, copy } = useCopied(url);
  return (
    <div className="flex gap-2">
      <LinkText id={id} url={url} />
      <Button size="lg" className="px-4" icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copy}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

/** Says so when readers see an older page than the one on the screen, with the one button that fixes it. */
export function OldVersion({ projectId, shared, page, look }: { projectId: string; shared: Shared; page: SharedPage; look: () => Promise<void> }) {
  const toast = useStore((s) => s.toast);
  const [busy, setBusy] = useState(false);
  if (!shared.slug || shared.stamp === page.stamp) return null;
  const update = async () => {
    setBusy(true);
    try {
      await sharePage(projectId, page);
      await look();
      toast('The shared page shows this version now. The link is the same.');
    } catch (e) {
      toast(problemText(e, 'The shared page was not updated. Check your connection and try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[10px] bg-sunken px-4 py-3 text-[15px] text-ink-2 no-print">
      <span>This page has changed. People with the link still see the version from {relativeTime(shared.updatedAt)}.</span>
      <Button loading={busy} onClick={update}>
        Update the shared page
      </Button>
    </div>
  );
}

/** Asks before the first link is made, and says exactly what people behind it will see. */
export function ShareDialog({ open, onClose, projectId, signedIn, shared, page, look }: { open: boolean; onClose: () => void; projectId: string; signedIn: boolean; shared: Shared | null | undefined; page: SharedPage; look: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const navigate = useNavigate();
  const slug = shared?.slug;
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The link is new here, so the next step is the button that copies it.
    if (open && slug) done.current?.querySelector('button')?.focus();
  }, [open, slug]);
  const create = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await sharePage(projectId, page);
      await look();
    } catch (e) {
      setProblem(problemText(e, 'The page was not shared. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };
  if (!signedIn)
    return (
      <Modal
        open={open}
        onClose={onClose}
        title="Share this page with a link"
        description="This needs a free account, so only you can change the page or take it down. Your project comes with you."
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              data-autofocus
              onClick={() => {
                rememberReturn(`${projectHref(projectId, 'recommendation')}?share=1`);
                navigate('/start?plan=free');
              }}
            >
              Create a free account
            </Button>
          </>
        }
      />
    );
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={slug ? 'Your page is ready to share' : 'Share this page with a link'}
      description={
        slug
          ? 'Send it to the people who decide. Their comments show up here, next to the line they are about.'
          : 'Anyone with the link can read this page, see where each number comes from, and comment on a line. They need no account. They can’t see single answers or open your project.'
      }
      footer={
        slug ? (
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" data-autofocus loading={busy} onClick={create}>
              Create the link
            </Button>
          </>
        )
      }
    >
      {slug ? (
        <div ref={done} className="space-y-3">
          <LinkText id="share-link-new" url={sharedUrl(slug)} />
          <CopyLink url={sharedUrl(slug)} />
        </div>
      ) : problem ? (
        <p role="alert" className="rounded-[10px] bg-dear-wash p-3 text-[14px] text-dear-deep ring-1 ring-dear-line">
          {problem}
        </p>
      ) : null}
    </Modal>
  );
}

/** The page that is behind a link, and what people said about it. */
export function SharePanel({ projectId, shared, look, unanswered }: { projectId: string; shared: Shared; look: () => Promise<void>; unanswered: number }) {
  const toast = useStore((s) => s.toast);
  const [closing, setClosing] = useState(false);
  if (!shared.slug) return null;
  const url = sharedUrl(shared.slug);
  const close = async () => {
    try {
      await unsharePage(projectId);
      await look();
      toast('The link no longer works.');
    } catch {
      toast('The link still works. Check your connection and try again.', 'error');
    }
  };
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[20px] leading-tight">Shared page</h2>
        <IconButton label="Open the shared page in a new tab" onClick={() => window.open(url, '_blank', 'noopener')}>
          <ExternalLink size={16} />
        </IconButton>
      </div>
      <p className="mt-1 text-[14.5px] leading-relaxed text-muted">Anyone with the link can read it and comment.</p>
      <div className="mt-3">
        <LinkField id="share-link" url={url} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 text-[14.5px]">
        {unanswered > 0 ? (
          <button type="button" onClick={() => document.querySelector('[data-thread="open"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })} className="min-h-8 font-semibold text-pine underline underline-offset-4">
            {unanswered === 1 ? 'See the open comment' : `See ${num(unanswered)} open comments`}
          </button>
        ) : (
          <span className="text-muted">{shared.comments.length ? 'Every comment is done.' : 'No comments yet.'}</span>
        )}
        <button type="button" onClick={() => setClosing(true)} className="min-h-8 text-muted underline-offset-4 hover:text-ink hover:underline">
          Stop sharing
        </button>
      </div>
      <ConfirmModal
        open={closing}
        onClose={() => setClosing(false)}
        onConfirm={() => void close()}
        title="Stop sharing this page?"
        description="The link stops working for everyone, for good. You keep the comments here. If you share the page again, it gets a new link."
        confirmLabel="Stop sharing"
      />
    </section>
  );
}
