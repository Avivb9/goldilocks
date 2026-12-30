import clsx from 'clsx';
import { ArrowRight, Menu as MenuIcon, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Logo } from '../Logo';
import { useCloud } from '../../lib/cloud';
import { useStore } from '../../store/useStore';

const LINKS = [
  { to: '/tour', label: 'Tour' },
  { to: '/#method', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/help', label: 'Help' },
];

/** The primary call to action. */
export function PrimaryLink({ to, children, size = 'md', className }: { to: string; children: ReactNode; size?: 'md' | 'lg'; className?: string }) {
  return (
    <Link
      to={to}
      className={clsx(
        'press inline-flex items-center justify-center gap-2 rounded-[10px] bg-pine font-semibold text-white hover:bg-pine-deep',
        size === 'lg' ? 'h-[52px] px-6 text-[16.5px]' : 'h-10 px-4 text-[14.5px]',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const signedIn = useCloud((s) => !!s.session);
  // Someone who works without an account has no other way back to their projects from here.
  const returning = useStore((s) => s.studies.some((x) => !x.sample));
  const next = signedIn || returning ? { to: '/projects', label: 'Your projects' } : { to: '/start?plan=free', label: 'Start free' };
  return (
    <header className="relative z-20 border-b border-line bg-canvas text-ink">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-6 px-5 md:px-10 lg:gap-8">
        <Link to="/" aria-label="Goldilocks home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-5 md:flex lg:gap-7" aria-label="Site">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="text-[15px] font-medium whitespace-nowrap text-ink-2 transition-colors hover:text-ink">
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-5 md:flex">
          {!signedIn && (
            <Link to="/signin" className="text-[15px] font-semibold whitespace-nowrap text-ink hover:text-pine">
              Sign in
            </Link>
          )}
          <Link to={next.to} className="press inline-flex h-10 items-center rounded-[10px] border border-line-strong bg-surface px-4 text-[14.5px] font-semibold whitespace-nowrap text-ink hover:border-ink">
            {next.label}
          </Link>
        </div>
        <button className="ml-auto rounded-[10px] p-2 text-ink hover:bg-sunken md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X size={20} /> : <MenuIcon size={20} />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line px-5 pt-2 pb-5 md:hidden">
          {(signedIn ? LINKS : [...LINKS, { to: '/signin', label: 'Sign in' }]).map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-line py-3 text-[16px] font-medium text-ink">
              {l.label}
            </Link>
          ))}
          <PrimaryLink to={next.to} className="mt-4 w-full">
            {next.label} <ArrowRight size={15} />
          </PrimaryLink>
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
          <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-brand-200">
            Find the price range your buyers accept, and explain how you got there.
          </p>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-white">Product</div>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/tour">Product tour</Link></li>
            <li><Link className="hover:text-white" to="/#method">How it works</Link></li>
            <li><Link className="hover:text-white" to="/pricing">Pricing</Link></li>
            <li><Link className="hover:text-white" to="/help">Help and method</Link></li>
            <li><Link className="hover:text-white" to="/example">See the example</Link></li>
          </ul>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-white">Company</div>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/about">About</Link></li>
            <li><Link className="hover:text-white" to="/changelog">Changelog</Link></li>
            <li><a className="hover:text-white" href="mailto:hello@avivbraun.com?subject=Goldilocks">Contact</a></li>
            <li><Link className="hover:text-white" to="/terms">Terms</Link></li>
            <li><Link className="hover:text-white" to="/privacy">Privacy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-2 px-5 py-5 text-[12.5px] text-brand-300 md:px-10">
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span>© {new Date().getFullYear()} Goldilocks</span>
            <Link className="hover:text-white" to="/about">Made by Aviv Braun</Link>
          </span>
          <span>Every number in the example is simulated.</span>
        </div>
      </div>
    </footer>
  );
}
