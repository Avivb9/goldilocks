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

export function GiltLink({ to, children, size = 'md', className }: { to: string; children: ReactNode; size?: 'md' | 'lg'; className?: string }) {
  return (
    <Link
      to={to}
      className={clsx(
        'press inline-flex items-center justify-center gap-2 rounded-[3px] bg-gilt font-semibold text-brand-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_1px_2px_rgba(138,100,20,0.35)] hover:bg-gilt-bright',
        size === 'lg' ? 'h-12 px-6 text-[15.5px]' : 'h-10 px-4 text-[14px]',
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
  const account = { to: signedIn ? '/studies' : '/signin', label: signedIn ? 'Open your studies' : 'Sign in' };
  return (
    <header className="relative z-20 bg-brand-900 text-white">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-8 px-5 md:px-10">
        <Link to="/" aria-label="Goldilocks home">
          <Logo inverse />
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Site">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="text-[14.5px] text-brand-200 transition-colors hover:text-white">
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-5 md:flex">
          <Link to={account.to} className="text-[14.5px] text-brand-200 hover:text-white">
            {account.label}
          </Link>
          <GiltLink to="/start?plan=team">
            Start free trial <ArrowRight size={15} />
          </GiltLink>
        </div>
        <button className="ml-auto rounded-[3px] p-2 text-brand-200 hover:bg-white/10 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X size={20} /> : <MenuIcon size={20} />}
        </button>
      </div>
      {open && (
        <div className="border-t border-white/10 px-5 pt-2 pb-5 md:hidden">
          {[...LINKS, account].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-white/10 py-3 text-[16px] text-brand-100">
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
    <footer className="bg-brand-950 text-brand-200">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-10">
        <div>
          <Logo inverse />
          <p className="mt-4 max-w-[36ch] font-serif text-[15px] leading-relaxed text-brand-200 italic">
            Price research, packaging models and a memo you can defend, in one workspace.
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
