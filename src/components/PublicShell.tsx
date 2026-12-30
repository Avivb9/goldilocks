import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogoMark } from './Logo';
import { Toaster } from './Toaster';

/** The frame around pages that open from a link, outside the app. */
export function PublicShell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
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

/** One thing to say, and one thing to do about it. */
export function PublicMessage({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <PublicShell>
      <div className="mx-auto mt-[12vh] max-w-lg rounded-[10px] border border-line bg-surface p-6 md:p-8">
        <h1 className="font-display text-[24px] leading-tight wrap-anywhere">{title}</h1>
        <div className="mt-2 text-[15.5px] leading-relaxed text-ink-2">{body}</div>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </PublicShell>
  );
}
