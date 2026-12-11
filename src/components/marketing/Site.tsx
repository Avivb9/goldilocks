import clsx from 'clsx';
import { ArrowRight, Menu as MenuIcon, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Logo } from '../Logo';
import { useCloud } from '../../lib/cloud';

const LINKS = [
  { to: '/tour', label: 'Tour' },
  { to: '/#method', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/help', label: 'Methodology' },
];

/** The primary call to action: tomato red with a hard ink shadow, like a bowl on the table. */
export function GiltLink({ to, children, size = 'md', className }: { to: string; children: ReactNode; size?: 'md' | 'lg'; className?: string }) {
  return (
    <Link
      to={to}
      className={clsx(
        'press inline-flex items-center justify-center gap-2 rounded-full bg-hot font-semibold text-white shadow-[0_4px_0_#1b1a33] hover:bg-hot-deep',
        size === 'lg' ? 'h-[54px] px-7 text-[16.5px]' : 'h-10 px-5 text-[14px]',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Secondary call to action: an outlined pill on any light ground. */
export function OutlineLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={clsx('press inline-flex h-[54px] items-center justify-center gap-2 rounded-full border-2 border-ink bg-canvas px-7 text-[16.5px] font-semibold text-ink hover:bg-white', className)}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const signedIn = useCloud((s) => !!s.session);
  const account = { to: signedIn ? '/studies' : '/signin', label: signedIn ? 'Open your studies' : 'Sign in' };
  return (
    <header className="relative z-20 bg-gilt-bright text-ink">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-8 px-5 md:px-10">
        <Link to="/" aria-label="Goldilocks home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Site">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="text-[15px] font-medium text-ink transition-colors hover:text-hot-deep">
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-5 md:flex">
          <Link to={account.to} className="text-[15px] font-semibold text-ink hover:text-hot-deep">
            {account.label}
          </Link>
          <Link to="/start?plan=team" className="press inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-canvas hover:bg-brand-700">
            Start free <ArrowRight size={15} />
          </Link>
        </div>
        <button className="ml-auto rounded-[10px] p-2 text-ink hover:bg-white/40 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X size={20} /> : <MenuIcon size={20} />}
        </button>
      </div>
      {open && (
        <div className="border-t border-ink/15 px-5 pt-2 pb-5 md:hidden">
          {[...LINKS, account].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-ink/15 py-3 text-[16px] font-medium text-ink">
              {l.label}
            </Link>
          ))}
          <GiltLink to="/start?plan=team" className="mt-4 w-full">
            Start free trial <ArrowRight size={15} />
          </GiltLink>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-brand-200">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-10">
        <div>
          <Logo inverse />
          <p className="mt-4 max-w-[36ch] font-serif text-[15px] leading-relaxed text-brand-200">
            Not too cheap. Not too steep. Price research, packaging models and a memo you can defend.
          </p>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-white">Product</div>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/tour">Product tour</Link></li>
            <li><Link className="hover:text-white" to="/#method">How it works</Link></li>
            <li><Link className="hover:text-white" to="/pricing">Pricing</Link></li>
            <li><Link className="hover:text-white" to="/help">Methodology</Link></li>
            <li><Link className="hover:text-white" to="/studies">Open the sample workspace</Link></li>
          </ul>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-white">Made by</div>
          <p className="mt-3 text-[14px] leading-relaxed">
            Designed and built by{' '}
            <a className="text-gilt-bright underline hover:text-white" href="https://avivbraun.com/?utm_source=goldilocks&utm_medium=product&utm_content=footer" target="_blank" rel="noreferrer">
              Aviv Braun
            </a>
            .
          </p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-2 px-5 py-5 text-[12.5px] text-brand-300 md:px-10">
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span>© {new Date().getFullYear()} Goldilocks</span>
            <Link className="hover:text-white" to="/terms">Terms</Link>
            <Link className="hover:text-white" to="/privacy">Privacy</Link>
            <a className="hover:text-white" href="mailto:hello@avivbraun.com">Contact</a>
          </span>
          <span>Every number in the sample workspace comes from synthetic data.</span>
        </div>
      </div>
    </footer>
  );
}
