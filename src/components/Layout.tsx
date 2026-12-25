import clsx from 'clsx';
import {
  Bell,
  BookOpen,
  Check,
  ChevronsUpDown,
  CircleHelp,
  FileText,
  FlaskConical,
  GitCompareArrows,
  Keyboard,
  LogOut,
  Search,
  Settings,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { planById } from '../data/pricing';
import { planSummary, signOut as cloudSignOut, useCloud } from '../lib/cloud';
import { num, relativeTime } from '../logic/format';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { useStore } from '../store/useStore';
import { CommandPalette } from './CommandPalette';
import { Logo, LogoMark } from './Logo';
import { Toaster } from './Toaster';
import { Avatar, ConfirmModal, Kbd, Menu, Modal } from './ui';
import { useFieldingEngine } from './useFieldingEngine';
import { useLiveResponses } from '../lib/surveys';

const NAV = [
  { to: '/studies', label: 'Studies', icon: FlaskConical, end: true, match: (p: string) => p.startsWith('/studies') },
  { to: '/lab', label: 'Packaging lab', short: 'Packaging', icon: SlidersHorizontal, match: (p: string) => p.startsWith('/lab') },
  { to: '/scenarios', label: 'Scenarios', icon: GitCompareArrows, match: (p: string) => p.startsWith('/scenarios') },
  { to: '/memos', label: 'Memos', icon: FileText, match: (p: string) => p.startsWith('/memos') },
  { to: '/settings/profile', label: 'Settings', icon: Settings, match: (p: string) => p.startsWith('/settings') },
];

/** Marks guide steps done as the user reaches each part of the workflow. */
function useGuideProgress() {
  const { pathname } = useLocation();
  const complete = useOnboarding((s) => s.complete);
  const studyName = useStore((s) => s.studies.find((x) => x.id === pathname.split('/')[2])?.name);
  useEffect(() => {
    const section = NAV.find((n) => n.match(pathname))?.label ?? (pathname.startsWith('/help') ? 'Help' : 'Page not found');
    document.title = `${pathname === '/studies/new' ? 'New study' : (studyName ?? section)} | Goldilocks`;
  }, [pathname, studyName]);
  useEffect(() => {
    if (/^\/studies\/[^/]+\/analysis/.test(pathname)) complete('estimate');
    if (pathname.startsWith('/scenarios')) complete('scenario');
    if (/^\/memos\/[^/]+/.test(pathname)) complete('memo');
  }, [pathname, complete]);
}

function GuideCard() {
  const done = useOnboarding((s) => s.done);
  const hidden = useOnboarding((s) => s.guideHidden);
  const setHidden = useOnboarding((s) => s.setGuideHidden);
  const next = GUIDE.find((g) => !done.includes(g.id));
  if (hidden) return null;
  const count = GUIDE.filter((g) => done.includes(g.id)).length;
  return (
    <div className="rounded-[10px] border border-white/10 bg-white/[0.04] p-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] text-white">{next ? 'Getting started' : 'You know the method'}</span>
        <span className="text-[11.5px] text-brand-200 tabular">
          {count} of {GUIDE.length}
        </span>
      </div>
      <ol className="mt-2.5 space-y-1">
        {GUIDE.map((g, i) => {
          const isDone = done.includes(g.id);
          const isNext = next?.id === g.id;
          return (
            <li key={g.id}>
              <NavLink
                to={g.href}
                className={clsx(
                  'flex items-center gap-2 rounded-[10px] px-1.5 py-1 text-[12.5px] transition-colors',
                  isNext ? 'bg-white/10 text-white' : 'text-brand-200 hover:text-white',
                )}
              >
                <span
                  className={clsx(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-bold',
                    isDone ? 'bg-brand-200 text-brand-950' : isNext ? 'ring-1 ring-white text-white' : 'ring-1 ring-white/25 text-brand-200',
                  )}
                >
                  {isDone ? <Check size={10} strokeWidth={3} /> : i + 1}
                </span>
                <span className={clsx(isDone && 'line-through decoration-white/30')}>{g.title}</span>
              </NavLink>
            </li>
          );
        })}
      </ol>
      {next ? (
        <p className="mt-2.5 text-[12px] leading-snug text-brand-200">{next.body}</p>
      ) : (
        <button onClick={() => setHidden(true)} className="mt-2.5 text-[12px] font-semibold text-white underline hover:text-brand-200">
          Hide this guide
        </button>
      )}
    </div>
  );
}

function Sidebar() {
  const { pathname } = useLocation();
  const studies = useStore((s) => s.studies);
  const scenarios = useStore((s) => s.scenarios);
  const memos = useStore((s) => s.memos);
  const fielding = studies.filter((s) => s.status === 'fielding');
  const counts: Record<string, number> = {
    Studies: studies.length,
    Scenarios: scenarios.length,
    Memos: memos.length,
  };
  return (
    <aside className="hidden w-[244px] shrink-0 flex-col overflow-x-hidden overflow-y-auto bg-brand-900 text-white scrollbar-thin [scrollbar-color:rgb(255_255_255/0.28)_transparent] md:flex no-print [&>*]:shrink-0">
      <div className="flex h-16 items-center px-5">
        <NavLink to="/studies" aria-label="Goldilocks, your studies">
          <Logo inverse />
        </NavLink>
      </div>
      <nav className="mt-3 flex flex-col px-3 short:mt-0" aria-label="Main">
        {NAV.map((n) => {
          const active = n.match(pathname);
          return (
            <NavLink
              key={n.to}
              to={n.to}
              className={clsx(
                'group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] transition-colors short:py-1.5',
                active ? 'bg-white/[0.13] text-white' : 'text-brand-200 hover:bg-white/[0.06] hover:text-white',
              )}
            >
              <n.icon size={16} strokeWidth={1.75} className={active ? 'text-white' : 'text-brand-300 group-hover:text-white'} />
              <span className="flex-1 font-medium">{n.label}</span>
              {counts[n.label] !== undefined && <span className={clsx('text-[12px] font-semibold tabular', active ? 'text-white' : 'text-brand-300')}>{counts[n.label]}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-7 px-5 text-[12px] text-brand-300 short:mt-3">Recent studies</div>
      <div className="mt-1.5 flex flex-col px-3">
        {studies.slice(0, 4).map((s, i) => (
          <NavLink
            key={s.id}
            to={s.status === 'draft' ? `/studies/new?draft=${s.id}` : s.status === 'fielding' ? `/studies/${s.id}/fielding` : `/studies/${s.id}/analysis`}
            className="flex items-center gap-2.5 truncate rounded-[10px] px-2.5 py-1.5 text-[13px] text-brand-200 short:py-1 hover:bg-white/[0.04] hover:text-white"
          >
            <span className="w-4 shrink-0 text-right text-[12px] text-brand-300 tabular">{i + 1}</span>
            <span className="truncate">{s.name}</span>
            <span
              className={clsx(
                'ml-auto h-1.5 w-1.5 shrink-0 rounded-full',
                s.status === 'completed' ? 'bg-brand-200' : s.status === 'fielding' ? 'ring-1 ring-brand-200' : 'bg-brand-600',
              )}
              title={s.status === 'completed' ? 'Closed' : s.status === 'fielding' ? 'Collecting answers' : 'Draft'}
            />
          </NavLink>
        ))}
      </div>

      <div className="mt-auto space-y-3 p-3 short:space-y-2">
        <GuideCard />
        {fielding[0] ? (
          <NavLink to={`/studies/${fielding[0].id}/fielding`} className="block rounded-[10px] border border-white/10 p-3 transition-colors hover:bg-white/[0.04]">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-brand-200">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-200 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-200" />
              </span>
              {fielding[0].sample ? 'Sample survey' : 'Collecting answers'}
            </div>
            <div className="mt-1 truncate text-[13px] font-medium text-white">{fielding[0].name}</div>
            <div className="mt-2 h-1 overflow-hidden rounded-[1px] bg-white/10">
              <div className="h-full bg-brand-200" style={{ width: `${Math.min(100, (fielding[0].responses.length / fielding[0].targetResponses) * 100)}%` }} />
            </div>
            <div className="mt-1.5 text-[11.5px] text-brand-200 tabular">
              {num(fielding[0].responses.length)} of {num(fielding[0].targetResponses)} {fielding[0].sample ? 'simulated answers' : 'answers'}
            </div>
          </NavLink>
        ) : null}
      </div>
    </aside>
  );
}

function MobileNav() {
  const { pathname } = useLocation();
  return (
    <nav className="grid grid-cols-5 gap-1 bg-brand-900 px-2 py-1.5 md:hidden no-print" aria-label="Main">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          className={clsx(
            'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[8px] text-[12px] font-medium',
            n.match(pathname) ? 'bg-white/10 text-white' : 'text-brand-200',
          )}
        >
          <n.icon size={16} aria-hidden /> {n.short ?? n.label}
        </NavLink>
      ))}
    </nav>
  );
}

function WorkspaceSwitcher() {
  const navigate = useNavigate();
  const toast = useStore((s) => s.toast);
  const account = useCloud((s) => s.account);
  const wsName = account ? account.company || `${account.name.split(' ')[0]}’s workspace` : 'Sample workspace';
  const wsPlan = account ? (planById(account.effective)?.name ?? 'Free') : 'Sample';
  return (
    <>
      <Menu
        align="left"
        width="w-64"
        trigger={({ toggle, open }) => (
          <button
            onClick={toggle}
            aria-expanded={open}
            className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 text-[13.5px] font-semibold text-ink hover:bg-sunken"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-[12px] text-brand-800">{wsName.charAt(0).toUpperCase()}</span>
            <span className="max-w-[16ch] truncate">{wsName}</span>
            <span className="hidden rounded bg-sunken px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-muted ring-1 ring-line xl:inline">{wsPlan}</span>
            <ChevronsUpDown size={14} className="text-faint" />
          </button>
        )}
        header={<div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">Workspaces</div>}
        items={[
          { label: wsName, icon: <Check size={14} className="text-brand-700" />, hint: 'Current', onSelect: () => toast(`You are already in ${wsName}`, 'info') },
          'divider',
          { label: 'Workspace settings', icon: <Settings size={14} />, onSelect: () => navigate('/settings/workspace') },
        ]}
      />
    </>
  );
}

function Notifications() {
  const notifications = useStore((s) => s.notifications);
  const markAllRead = useStore((s) => s.markAllRead);
  const markRead = useStore((s) => s.markRead);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read).length;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-notif]')) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="relative" data-notif>
      <button
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute top-0 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[10px] border border-line bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[14px] font-semibold">Notifications</span>
            <button className="text-[12px] font-medium text-brand-700 hover:text-brand-800 disabled:text-faint" disabled={!unread} onClick={markAllRead}>
              Mark all as read
            </button>
          </div>
          <div className="max-h-[380px] overflow-y-auto scrollbar-thin">
            {notifications.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-muted">Nothing yet. You will see a note here when a study gets answers or reaches its target.</p>}
            {notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  markRead(n.id);
                  setOpen(false);
                  navigate(n.href);
                }}
                className="flex w-full gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0 hover:bg-canvas"
              >
                <span className={clsx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-600')} />
                <span className="min-w-0 flex-1">
                  <span className={clsx('block text-[13px]', n.read ? 'text-ink-2' : 'font-semibold text-ink')}>{n.title}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-muted">{n.body}</span>
                  <span className="mt-1 block text-[11px] text-faint">{relativeTime(n.at)}</span>
                </span>
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setOpen(false);
              navigate('/settings/notifications');
            }}
            className="block w-full border-t border-line bg-canvas px-4 py-2.5 text-center text-[12px] font-medium text-muted hover:text-ink"
          >
            Notification settings
          </button>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const navigate = useNavigate();
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);
  const profile = useStore((s) => s.settings.profile);
  const session = useCloud((s) => s.session);
  const account = useCloud((s) => s.account);
  const [signOut, setSignOut] = useState(false);
  const name = account?.name || profile.name || 'Guest';
  const email = session?.user.email ?? 'Sample workspace, not signed in';
  return (
    <>
      <Menu
        width="w-64"
        trigger={({ toggle, open }) => (
          <button onClick={toggle} aria-expanded={open} aria-label="User menu" className="flex items-center gap-2 rounded-[10px] py-1 pr-1.5 pl-1 hover:bg-sunken">
            <Avatar name={name} size={28} />
            <span className="hidden text-left leading-tight whitespace-nowrap xl:block">
              <span className="block text-[13px] font-semibold text-ink">{name}</span>
              <span className="block text-[11px] text-muted">{account ? (planById(account.effective)?.name ?? 'Free') + ' plan' : 'Exploring the sample'}</span>
            </span>
          </button>
        )}
        header={
          <div className="mb-1 border-b border-line px-2.5 pt-2 pb-2.5">
            <div className="text-[13px] font-semibold">{name}</div>
            <div className="truncate text-[12px] text-muted">{email}</div>
          </div>
        }
        items={[
          { label: 'Profile', icon: <User size={14} />, onSelect: () => navigate('/settings/profile') },
          { label: 'Plan and billing', icon: <Settings size={14} />, onSelect: () => navigate('/settings/billing') },
          { label: 'Keyboard shortcuts', icon: <Keyboard size={14} />, hint: '?', onSelect: () => setShortcutsOpen(true) },
          'divider',
          { label: 'Show the welcome', icon: <BookOpen size={14} />, onSelect: () => setIntroOpen(true) },
          { label: 'Help & methodology', icon: <CircleHelp size={14} />, onSelect: () => navigate('/help') },
          'divider',
          session
            ? { label: 'Sign out', icon: <LogOut size={14} />, onSelect: () => setSignOut(true) }
            : { label: 'Sign in', icon: <LogOut size={14} />, onSelect: () => navigate('/signin') },
        ]}
      />
      <ConfirmModal
        open={signOut}
        onClose={() => setSignOut(false)}
        onConfirm={() => void cloudSignOut()}
        title="Sign out of Goldilocks?"
        description="Your studies, scenarios and memos are saved to your account. Sign in on any browser to pick up where you left off."
        confirmLabel="Sign out"
        danger={false}
      />
    </>
  );
}

/** One line under the header: sample-mode nudge, trial countdown or a billing problem. */
function AccountBar() {
  const navigate = useNavigate();
  const { ready, session, account } = useCloud();
  if (!ready) return null;
  let tone: 'info' | 'warn' | 'ok' = 'info';
  let text: string;
  let action: { label: string; to: string };
  if (!session) {
    text = 'Your work is saved in this browser only.';
    action = { label: 'Create a free account', to: '/start?plan=free' };
  } else {
    const sum = planSummary(account, (id) => planById(id)?.name ?? id);
    if (!sum) return null;
    tone = sum.tone;
    text = sum.text;
    action = { label: account?.hasBilling ? 'Open billing' : 'Choose a plan', to: '/settings/billing' };
  }
  return (
    <div
      role="status"
      className={clsx(
        'flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2 text-center text-[13px] no-print',
        tone === 'warn' ? 'border-dear-line bg-dear-wash text-dear-deep' : 'border-line bg-sunken text-ink-2',
      )}
    >
      <span>{text}</span>
      <button onClick={() => navigate(action.to)} className="font-semibold text-brand-900 underline underline-offset-2">
        {action.label}
      </button>
    </div>
  );
}

function ShortcutsModal() {
  const open = useStore((s) => s.shortcutsOpen);
  const setOpen = useStore((s) => s.setShortcutsOpen);
  const rows: [string[], string][] = [
    [['Ctrl', 'K'], 'Open the command palette'],
    [['?'], 'Show keyboard shortcuts'],
    [['G', 'S'], 'Go to Studies'],
    [['G', 'L'], 'Go to Packaging lab'],
    [['G', 'C'], 'Go to Scenarios'],
    [['G', 'M'], 'Go to Memos'],
    [['N'], 'New study'],
    [['Esc'], 'Close dialogs and menus'],
  ];
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts" width="max-w-md">
      <div className="divide-y divide-line">
        {rows.map(([keys, label]) => (
          <div key={label} className="flex items-center justify-between py-2.5 text-[13.5px]">
            <span className="text-ink-2">{label}</span>
            <span className="flex gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function useGlobalShortcuts() {
  const navigate = useNavigate();
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);
  useEffect(() => {
    let lastG = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = useStore.getState();
      if (st.paletteOpen || st.introOpen || document.querySelector('[role="dialog"]')) return;
      const k = e.key.toLowerCase();
      if (e.key === '?') {
        setShortcutsOpen(true);
        return;
      }
      if (k === 'g') {
        lastG = Date.now();
        return;
      }
      if (Date.now() - lastG < 900) {
        const map: Record<string, string> = { s: '/studies', l: '/lab', c: '/scenarios', m: '/memos' };
        if (map[k]) navigate(map[k]);
        lastG = 0;
        return;
      }
      if (k === 'n') navigate('/studies/new');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, setShortcutsOpen]);
}

export function Layout() {
  const setPaletteOpen = useStore((s) => s.setPaletteOpen);
  const { pathname } = useLocation();
  useFieldingEngine();
  useLiveResponses();
  useGlobalShortcuts();
  useGuideProgress();
  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
  }, [pathname]);
  return (
    <div className="flex h-screen print-shell">
      <a href="#content" className="skip-link no-print" onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }}>
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b sm:gap-3 border-line bg-surface px-4 md:px-7 no-print">
          <div className="md:hidden">
            <LogoMark size={26} />
          </div>
          <WorkspaceSwitcher />
          <button
            onClick={() => setPaletteOpen(true)}
            aria-label="Search"
            className="mx-auto flex h-9 w-9 min-w-0 shrink-0 items-center justify-center sm:w-full sm:max-w-md sm:shrink sm:justify-start gap-2 rounded-[10px] border border-line bg-canvas px-0 sm:px-3 text-[13px] text-faint transition-colors hover:border-line-strong"
          >
            <Search size={15} />
            <span className="hidden flex-1 truncate text-left sm:block">Search studies, scenarios, memos…</span>
            <span className="hidden gap-0.5 sm:flex">
              <Kbd>Ctrl</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          <div className="flex items-center gap-1">
            <Notifications />
            <UserMenu />
          </div>
        </header>
        <AccountBar />
        <MobileNav />
        <main id="content" tabIndex={-1} className="flex-1 overflow-y-auto outline-none">
          <div className="mx-auto max-w-[1320px] px-4 py-8 md:px-10">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette />
      <ShortcutsModal />
      <Toaster />
    </div>
  );
}
