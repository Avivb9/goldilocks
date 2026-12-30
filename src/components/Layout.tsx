import clsx from 'clsx';
import { Bell, BookOpen, Check, ChevronsUpDown, CircleHelp, FolderKanban, Keyboard, LogOut, Search, Settings, User, X } from 'lucide-react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { planName } from '../data/pricing';
import { accountName, signOut as cloudSignOut, useCloud } from '../lib/cloud';
import { PageLoading } from '../lib/page';
import { num, relativeTime } from '../logic/format';
import { hasRange, NEW_PROJECT, projectHref, projectStatus, STAGES } from '../logic/project';
import type { Study } from '../logic/types';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useOnboarding } from '../store/onboarding';
import { useStore } from '../store/useStore';
import { CommandPalette } from './CommandPalette';
import { Logo, LogoMark } from './Logo';
import { Toaster } from './Toaster';
import { Avatar, ConfirmModal, Kbd, Menu, Modal } from './ui';
import { useFieldingEngine } from './useFieldingEngine';
import { NEEDS, useAbility } from '../lib/abilities';
import { usePayments } from '../lib/payments';
import { useNewComments } from '../lib/shares';
import { useStartOfPage } from '../lib/startOfPage';
import { planSummary, subscribed } from '../logic/unlock';
import { useLiveResponses } from '../lib/surveys';
import { useTeams } from '../lib/teams';

const NAV = [
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/example', label: 'Example', icon: BookOpen },
  { to: '/settings/profile', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help', icon: CircleHelp },
] as const;

/** Which menu item the open page belongs to. Sample projects live under the example. */
function useSection() {
  const { pathname } = useLocation();
  const [, area, id] = pathname.split('/');
  const study = useStore((s) => (area === 'projects' ? s.studies.find((x) => x.id === id) : undefined));
  const section = area === 'example' || study?.sample ? 'Example' : area === 'projects' || area === 'texts' ? 'Projects' : area === 'settings' ? 'Settings' : area === 'help' ? 'Help' : null;
  return { section, study, pathname };
}

function usePageTitle() {
  const { section, study, pathname } = useSection();
  const stage = STAGES.find((s) => s.id === pathname.split('/')[3])?.label;
  const title = study ? `${study.name}${stage ? `, ${stage}` : ''}` : pathname.startsWith('/projects/new') ? 'New project' : (section ?? 'Page not found');
  useEffect(() => {
    document.title = `${title} | Goldilocks`;
  }, [title]);
}

const byNewest = (a: Study, b: Study) => b.updatedAt.localeCompare(a.updatedAt);

/** The way to a first recommendation, read from the person's own latest project. */
function FirstProject() {
  const studies = useStore((s) => s.studies);
  const opened = useOnboarding((s) => s.done.includes('memo'));
  const complete = useOnboarding((s) => s.complete);
  const hidden = useOnboarding((s) => s.guideHidden);
  const setHidden = useOnboarding((s) => s.setGuideHidden);
  const { study: current, pathname } = useSection();
  const study = useMemo(() => studies.filter((s) => !s.sample).sort(byNewest)[0], [studies]);
  const ready = !!study && hasRange(study);
  const reading = !!current && !current.sample && pathname.endsWith('/recommendation') && hasRange(current);
  useEffect(() => {
    if (reading) complete('memo');
  }, [reading, complete]);
  if (hidden || opened) return null;
  const n = study?.responses.length ?? 0;
  const steps = [
    { title: 'Create a survey or import answers', done: !!study && study.status !== 'draft', to: study ? projectHref(study.id, 'ask') : NEW_PROJECT },
    { title: n > 0 && n < MIN_ANSWERS ? `Get ${MIN_ANSWERS} answers, ${num(n)} so far` : `Get ${MIN_ANSWERS} answers`, done: n >= MIN_ANSWERS, to: study ? projectHref(study.id, 'ask') : NEW_PROJECT },
    { title: 'Read your range', done: ready, to: study ? projectHref(study.id, 'range') : NEW_PROJECT },
    { title: 'Share the recommendation', done: false, to: study ? projectHref(study.id, 'recommendation') : NEW_PROJECT },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="rounded-[10px] border border-white/15 p-3" aria-label="Your first project">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] font-semibold text-white">Your first project</h2>
        <button onClick={() => setHidden(true)} aria-label="Hide these steps" className="-mr-1.5 flex h-7 w-7 items-center justify-center rounded-[8px] text-brand-200 hover:bg-white/10 hover:text-white">
          <X size={14} />
        </button>
      </div>
      <ol className="mt-1.5">
        {steps.map((s, i) => (
          <li key={i}>
            <Link to={s.to} aria-current={i === next ? 'step' : undefined} className={clsx('flex items-start gap-2 rounded-[8px] px-1.5 py-1.5 text-[13px] leading-snug transition-colors hover:bg-white/[0.06]', i === next ? 'font-semibold text-white' : 'text-brand-200')}>
              <span className="flex h-[18px] w-4 shrink-0 items-center justify-center tabular">{s.done ? <Check size={14} strokeWidth={2.5} aria-label="Done" /> : i + 1}</span>
              {s.title}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Sidebar() {
  const { section } = useSection();
  const studies = useStore((s) => s.studies);
  const own = useMemo(() => studies.filter((s) => !s.sample).sort(byNewest), [studies]);
  return (
    <aside className="hidden w-[244px] shrink-0 flex-col overflow-x-hidden overflow-y-auto bg-brand-900 text-white scrollbar-thin [scrollbar-color:rgb(255_255_255/0.28)_transparent] md:flex no-print [&>*]:shrink-0">
      <div className="flex h-16 items-center px-5">
        <Link to="/projects" aria-label="Goldilocks, your projects">
          <Logo inverse />
        </Link>
      </div>
      <nav className="mt-3 flex flex-col px-3 short:mt-0" aria-label="Main">
        {NAV.map((n) => {
          const active = section === n.label;
          return (
            <Link
              key={n.to}
              to={n.to}
              aria-current={active ? 'true' : undefined}
              className={clsx(
                'group flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-[14.5px] font-medium transition-colors short:min-h-9',
                active ? 'bg-white/[0.13] text-white' : 'text-brand-200 hover:bg-white/[0.06] hover:text-white',
              )}
            >
              <n.icon size={17} strokeWidth={1.75} aria-hidden />
              {n.label}
            </Link>
          );
        })}
      </nav>

      {own.length > 0 && (
        <nav aria-label="Recent projects" className="mt-7 px-3 short:mt-4">
          <h2 className="px-3 text-[13px] text-brand-200">Recent projects</h2>
          <ul className="mt-1">
            {own.slice(0, 5).map((s) => (
              <li key={s.id}>
                <NavLink
                  to={projectHref(s.id)}
                  className={({ isActive }) => clsx('block rounded-[10px] px-3 py-1.5 transition-colors hover:bg-white/[0.06]', isActive ? 'bg-white/[0.08]' : '')}
                >
                  <span className="block truncate text-[14px] text-white">{s.name}</span>
                  <span className="block truncate text-[12.5px] text-brand-200 tabular">{projectStatus(s)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mt-auto p-3">
        <FirstProject />
      </div>
    </aside>
  );
}

function MobileNav() {
  const { section } = useSection();
  return (
    <nav className="grid grid-cols-4 gap-1 bg-brand-900 px-2 py-1.5 md:hidden no-print" aria-label="Main">
      {NAV.map((n) => (
        <Link
          key={n.to}
          to={n.to}
          aria-current={section === n.label ? 'true' : undefined}
          className={clsx(
            'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[8px] text-[12.5px] font-medium',
            section === n.label ? 'bg-white/[0.13] text-white' : 'text-brand-200',
          )}
        >
          <n.icon size={16} aria-hidden /> {n.label}
        </Link>
      ))}
    </nav>
  );
}

function WorkspaceSwitcher() {
  const navigate = useNavigate();
  const { section } = useSection();
  const account = useCloud((s) => s.account);
  const own = account?.company || 'My workspace';
  const inExample = section === 'Example';
  const wsName = inExample ? 'Example workspace' : own;
  const wsPlan = inExample ? 'Sample data' : account ? planName(account.effective) : null;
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
            {wsPlan && <span className="hidden rounded-[6px] bg-sunken px-1.5 py-0.5 text-[12px] font-medium whitespace-nowrap text-ink-2 xl:inline">{wsPlan}</span>}
            <ChevronsUpDown size={14} className="text-faint" />
          </button>
        )}
        items={[
          { label: own, icon: <Check size={14} className={inExample ? 'invisible' : 'text-brand-700'} />, hint: inExample ? undefined : 'Open now', onSelect: () => navigate('/projects') },
          { label: 'Example workspace', icon: <Check size={14} className={inExample ? 'text-brand-700' : 'invisible'} />, hint: inExample ? 'Open now' : undefined, onSelect: () => navigate('/example') },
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
  const sharing = useAbility(NEEDS.sharing, open);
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
        type="button"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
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
        <div className="absolute right-0 z-40 mt-1.5 w-[380px] overflow-hidden rounded-[10px] border border-line-strong bg-surface shadow-pop max-sm:fixed max-sm:inset-x-4 max-sm:top-14 max-sm:w-auto">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[15px] font-semibold">Notifications</span>
            <button type="button" className="min-h-8 text-[13.5px] font-semibold text-pine underline-offset-4 hover:underline disabled:font-normal disabled:text-muted disabled:no-underline" disabled={!unread} onClick={markAllRead}>
              Mark all as read
            </button>
          </div>
          <div className="max-h-[380px] overflow-y-auto scrollbar-thin">
            {notifications.length === 0 && <p className="px-4 py-6 text-[14px] leading-relaxed text-muted">Nothing yet. You get a note here when a survey is halfway and when it reaches its target{sharing ? ', and when someone comments on a page you shared' : ''}.</p>}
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
                  <span className={clsx('block text-[14px]', n.read ? 'text-ink-2' : 'font-semibold text-ink')}>{n.title}</span>
                  <span className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</span>
                  <span className="mt-1 block text-[12.5px] text-muted">{relativeTime(n.at)}</span>
                </span>
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setOpen(false);
              navigate('/settings/notifications');
            }}
            className="block w-full border-t border-line bg-canvas px-4 py-3 text-center text-[13.5px] font-medium text-muted hover:text-ink"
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
  const name = accountName(account) || profile.name || account?.email || 'Guest';
  const email = session?.user.email ?? 'Not signed in';
  return (
    <>
      <Menu
        width="w-64"
        trigger={({ toggle, open }) => (
          <button onClick={toggle} aria-expanded={open} aria-label="User menu" className="flex items-center gap-2 rounded-[10px] py-1 pr-1.5 pl-1 hover:bg-sunken">
            <Avatar name={name} size={28} />
            <span className="hidden text-left leading-tight whitespace-nowrap xl:block">
              <span className="block text-[13px] font-semibold text-ink">{name}</span>
              <span className="block text-[11px] text-muted">{account ? `${planName(account.effective)} plan` : 'Saved in this browser'}</span>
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
          { label: 'How a project works', icon: <BookOpen size={14} />, onSelect: () => setIntroOpen(true) },
          { label: 'Help and method', icon: <CircleHelp size={14} />, onSelect: () => navigate('/help') },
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
        description="Your projects are saved to your account. Sign in on any browser to pick up where you left off."
        confirmLabel="Sign out"
        danger={false}
      />
    </>
  );
}

/** One line under the header: sample-mode nudge, trial countdown or a billing problem. */
function AccountBar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { ready, session, account } = useCloud();
  const canBuy = usePayments((s) => s.open);
  if (!ready) return null;
  let tone: 'info' | 'warn' | 'ok' = 'info';
  let text: string;
  let action: { label: string; to: string };
  if (!session) {
    text = 'Your work is saved in this browser only.';
    action = { label: 'Create a free account', to: '/start?plan=free' };
  } else {
    // The billing page says the same thing itself, next to what to do about it.
    const sum = pathname === '/settings/billing' ? null : planSummary(account, planName(account?.plan));
    if (!sum) return null;
    tone = sum.tone;
    text = sum.text;
    action = { label: subscribed(account) ? 'Open billing' : canBuy ? 'Choose a plan' : 'See your plan', to: '/settings/billing' };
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
    [['Ctrl', 'K'], 'Search projects and actions'],
    [['N'], 'New project'],
    [['?'], 'Show keyboard shortcuts'],
    [['1', '4'], 'Open stage 1 to 4 of this project'],
    [['G', 'P'], 'Go to Projects'],
    [['G', 'E'], 'Go to the example'],
    [['G', 'S'], 'Go to Settings'],
    [['G', 'H'], 'Go to Help'],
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
        const map: Record<string, string> = { p: '/projects', e: '/example', s: '/settings/profile', h: '/help' };
        if (map[k]) navigate(map[k]);
        lastG = 0;
        return;
      }
      if (k === 'n') navigate(NEW_PROJECT);
      // The stages are numbered steps, so 1 to 4 open them.
      const [, area, id] = window.location.pathname.split('/');
      const stage = STAGES[Number(k) - 1];
      if (stage && area === 'projects' && id && id !== 'new') navigate(projectHref(id, stage.id));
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
  useNewComments();
  useTeams();
  useGlobalShortcuts();
  usePageTitle();
  useStartOfPage(pathname);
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
            <span className="hidden flex-1 truncate text-left sm:block">Search projects</span>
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
        <main id="content" tabIndex={-1} className="relative flex-1 overflow-y-auto outline-none">
          <div className="mx-auto max-w-[1320px] px-4 py-8 md:px-10 print:max-w-none print:p-0">
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      <CommandPalette />
      <ShortcutsModal />
      <Toaster />
    </div>
  );
}
