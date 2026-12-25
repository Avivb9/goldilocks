import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, CircleHelp, CornerDownLeft, FileText, FolderKanban, Keyboard, MessageSquareText, Plus, Ruler, Search, Settings, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { money } from '../logic/format';
import { hasRange, NEW_PROJECT, projectHref, projectStatus, rangeOf, STAGES, type StageId } from '../logic/project';
import { useStore } from '../store/useStore';
import { Kbd } from './ui';

const STAGE_ICON: Record<StageId, LucideIcon> = { ask: MessageSquareText, range: Ruler, packages: SlidersHorizontal, recommendation: FileText };

interface Cmd {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette() {
  const open = useStore((s) => s.paletteOpen);
  const setOpen = useStore((s) => s.setPaletteOpen);
  const studies = useStore((s) => s.studies);
  const scenarios = useStore((s) => s.scenarios);
  const memos = useStore((s) => s.memos);
  const setIntroOpen = useStore((s) => s.setIntroOpen);
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);
  const loadScenario = useStore((s) => s.loadScenario);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useStore.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    const go = (path: string) => () => navigate(path);
    // Newest first, and the person's own projects before the examples.
    const projects = [...studies].sort((a, b) => Number(!!a.sample) - Number(!!b.sample) || b.updatedAt.localeCompare(a.updatedAt));
    const here = studies.find((s) => s.id === window.location.pathname.split('/')[2]) ?? projects[0];
    return [
      { id: 'new', group: 'Actions', label: 'New project', hint: 'N', icon: Plus, run: go(NEW_PROJECT) },
      ...(here
        ? STAGES.map((st, i) => ({ id: `stage-${st.id}`, group: here.name, label: st.label, hint: String(i + 1), icon: STAGE_ICON[st.id], run: go(projectHref(here.id, st.id)) }))
        : []),
      ...projects.map((s) => ({
        id: `project-${s.id}`,
        group: s.sample ? 'Example projects' : 'Projects',
        label: s.name,
        hint: projectStatus(s),
        icon: FolderKanban,
        run: go(projectHref(s.id)),
      })),
      ...projects
        .filter((s) => hasRange(s))
        .map((s) => ({ id: `rec-${s.id}`, group: 'Recommendations', label: s.name, hint: `${money(s.rec?.price ?? Math.round(rangeOf(s).opp!), s.currency)} a ${s.billing === 'annual' ? 'year' : 'month'}`, icon: FileText, run: go(projectHref(s.id, 'recommendation')) })),
      ...memos.map((m) => ({
        id: `text-${m.id}`,
        group: 'Your versions',
        label: m.title,
        hint: studies.find((s) => s.id === m.studyId)?.name,
        icon: FileText,
        run: go(studies.some((s) => s.id === m.studyId) ? `${projectHref(m.studyId, 'recommendation')}/text/${m.id}` : `/texts/${m.id}`),
      })),
      ...(here
        ? scenarios.map((s) => ({
            id: `option-${s.id}`,
            group: 'Options',
            label: s.name,
            icon: SlidersHorizontal,
            run: () => {
              loadScenario(s.id);
              navigate(projectHref(here.id, 'packages'));
            },
          }))
        : []),
      { id: 'nav-projects', group: 'Go to', label: 'Projects', icon: FolderKanban, run: go('/projects') },
      { id: 'nav-example', group: 'Go to', label: 'Example workspace', icon: BookOpen, run: go('/example') },
      { id: 'nav-settings', group: 'Go to', label: 'Settings', icon: Settings, run: go('/settings/profile') },
      { id: 'nav-help', group: 'Go to', label: 'Help and method', icon: CircleHelp, run: go('/help') },
      { id: 'how', group: 'Go to', label: 'How a project works', icon: BookOpen, run: () => setIntroOpen(true) },
      { id: 'keys', group: 'Go to', label: 'Keyboard shortcuts', hint: '?', icon: Keyboard, run: () => setShortcutsOpen(true) },
    ];
    // Reading the address on open is enough: the dialog closes on every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, studies, scenarios, memos, navigate, setIntroOpen, setShortcutsOpen, loadScenario]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return commands;
    return commands.filter((c) => `${c.label} ${c.group} ${c.hint ?? ''}`.toLowerCase().includes(t));
  }, [commands, q]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = (c: Cmd) => {
    setOpen(false);
    c.run();
  };

  const groups = filtered.reduce<Record<string, { c: Cmd; i: number }[]>>((acc, c, i) => {
    (acc[c.group] ||= []).push({ c, i });
    return acc;
  }, {});

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[65] flex items-start justify-center p-4 pt-[12vh] no-print">
          <motion.div className="fixed inset-0 bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search projects and actions"
            className="relative w-full max-w-xl overflow-hidden rounded-[10px] border border-line bg-surface shadow-pop"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.14 }}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search size={17} className="text-faint" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActive((a) => Math.min(filtered.length - 1, a + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActive((a) => Math.max(0, a - 1));
                  } else if (e.key === 'Enter' && filtered[active]) {
                    e.preventDefault();
                    run(filtered[active]);
                  } else if (e.key === 'Escape') {
                    setOpen(false);
                  }
                }}
                aria-label="Search projects and actions"
                placeholder="Search projects, recommendations and settings"
                className="palette-input h-13 flex-1 bg-transparent py-4 text-[15px] outline-none placeholder:text-faint"
              />
              <Kbd>Esc</Kbd>
            </div>
            <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2 scrollbar-thin">
              {filtered.length === 0 && (
                <div className="px-3 py-10 text-center text-[14px] text-muted">Nothing matches “{q}”. Try a project name.</div>
              )}
              {Object.entries(groups).map(([g, rows]) => (
                <div key={g} className="mb-1">
                  <div className="px-2.5 pt-2 pb-1 text-[13px] font-semibold text-muted">{g}</div>
                  {rows.map(({ c, i }) => (
                    <button
                      key={c.id}
                      data-idx={i}
                      onMouseMove={() => setActive(i)}
                      onClick={() => run(c)}
                      className={clsx(
                        'flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left text-[14px]',
                        i === active ? 'bg-brand-50 text-ink' : 'text-ink-2',
                      )}
                    >
                      <c.icon size={16} className={i === active ? 'text-brand-700' : 'text-faint'} />
                      <span className="min-w-0 flex-1 truncate">{c.label}</span>
                      {c.hint && <span className="max-w-[45%] truncate text-[13px] text-muted tabular">{c.hint}</span>}
                      {i === active && <CornerDownLeft size={14} className="text-brand-700" />}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 border-t border-line bg-canvas px-4 py-2 text-[12px] text-faint">
              <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
              <span className="flex items-center gap-1"><Kbd>↵</Kbd> open</span>
              <span className="ml-auto flex items-center gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd> toggle</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
