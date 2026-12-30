import clsx from 'clsx';
import { Check, Copy, Download, FileUp, LogOut, MoreHorizontal, PenLine, Trash2 } from 'lucide-react';
import { Suspense, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { PageLoading } from '../lib/page';
import { unsharePage } from '../lib/shares';
import { publishStudy } from '../lib/surveys';
import { endTeam, leaveTeam } from '../lib/teams';
import { downloadText, responsesToCsv } from '../logic/csv';
import { num, slugify } from '../logic/format';
import { knownFeatures } from '../logic/pack';
import { projectHref, projectStages } from '../logic/project';
import type { Study } from '../logic/types';
import { NotFoundPage } from '../pages/NotFoundPage';
import { useStore } from '../store/useStore';
import { ImportCsvModal } from './study';
import { TeamButton } from './TeamPanel';
import { Badge, Button, ConfirmModal, FieldError, Input, Label, Menu, Modal } from './ui';

/** The project the current stage belongs to. Undefined only while a new one is being written. */
export const useProject = () => useOutletContext<{ study: Study | undefined }>().study;

/** Rename, copy, import, export and delete, wherever a project is shown. */
export function ProjectMenu({ study, onDeleted }: { study: Study; onDeleted?: () => void }) {
  const updateStudy = useStore((s) => s.updateStudy);
  const duplicateStudy = useStore((s) => s.duplicateStudy);
  const deleteStudy = useStore((s) => s.deleteStudy);
  const toast = useStore((s) => s.toast);
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const n = study.responses.length;
  const open = !!study.live && study.status === 'fielding';

  const member = study.team?.role === 'member';
  const sharing = study.team?.role === 'owner';

  const leave = async () => {
    try {
      await leaveTeam(study.id);
    } catch {
      toast('You are still in the project. Check your connection and try again.', 'error');
      return;
    }
    toast(`You left “${study.name}”.`);
    onDeleted?.();
  };
  const remove = async () => {
    if (open) {
      try {
        // Otherwise the link would keep taking answers that nobody can see.
        await publishStudy(study, 'completed');
      } catch {
        toast('The project is still here, because its survey link could not be closed. Check your connection and try again.', 'error');
        return;
      }
    }
    try {
      if (sharing) await endTeam(study.id);
    } catch {
      toast('The project is still here, because the people in it could not be taken off. Check your connection and try again.', 'error');
      return;
    }
    try {
      await unsharePage(study.id, true);
    } catch {
      toast('The project is still here, because its shared page could not be closed. Check your connection and try again.', 'error');
      return;
    }
    deleteStudy(study.id);
    toast(`Deleted “${study.name}”`);
    onDeleted?.();
  };
  const rename = () => {
    if (!name.trim()) return;
    updateStudy(study.id, { name: name.trim() });
    setRenaming(false);
  };

  return (
    <>
      <Menu
        trigger={({ toggle, open: isOpen }) => (
          <button
            onClick={toggle}
            aria-expanded={isOpen}
            aria-label={`More actions for ${study.name}`}
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-muted hover:bg-sunken hover:text-ink"
          >
            <MoreHorizontal size={18} />
          </button>
        )}
        items={[
          {
            label: 'Rename',
            icon: <PenLine size={14} />,
            onSelect: () => {
              setName(study.name);
              setRenaming(true);
            },
          },
          {
            label: 'Copy as a new project',
            icon: <Copy size={14} />,
            onSelect: () => {
              const id = duplicateStudy(study.id);
              if (!id) return;
              toast('Copied the questions into a new project. The answers stay with the old one.');
              navigate(projectHref(id, 'ask'));
            },
          },
          { label: 'Import answers (CSV)', icon: <FileUp size={14} />, onSelect: () => setImporting(true) },
          ...(n > 0
            ? [
                {
                  label: 'Export answers (CSV)',
                  icon: <Download size={14} />,
                  onSelect: () => {
                    downloadText(`${study.sample ? 'sample-' : ''}${slugify(study.name)}-answers.csv`, responsesToCsv(study.responses, knownFeatures(study)));
                    toast(`Exported ${num(n)} ${study.sample ? 'simulated ' : ''}${n === 1 ? 'answer' : 'answers'}`);
                  },
                },
              ]
            : []),
          'divider',
          member ? { label: 'Leave project', icon: <LogOut size={14} />, danger: true, onSelect: () => setDeleting(true) } : { label: 'Delete', icon: <Trash2 size={14} />, danger: true, onSelect: () => setDeleting(true) },
        ]}
      />
      <Modal
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename this project"
        description={`Buyers never see this name, they see the product name. It is at the top of the recommendation.${study.team ? ' It changes for everyone in the project.' : ''}`}
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!name.trim()} onClick={rename}>
              Save name
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            rename();
          }}
        >
          <Label htmlFor="project-name">Project name</Label>
          <Input id="project-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          <FieldError>{name.trim() ? undefined : 'Give the project a name.'}</FieldError>
        </form>
      </Modal>
      <ConfirmModal
        open={deleting}
        onClose={() => setDeleting(false)}
        title={member ? `Leave “${study.name}”?` : `Delete “${study.name}”?`}
        description={
          member
            ? 'It goes out of your list. The others keep it, with everything you changed. To come back you need a new invite.'
            : `This removes the project${n ? ` and its ${num(n)} ${n === 1 ? 'answer' : 'answers'}` : ''}${sharing ? ', for you and everyone you invited' : ''}. It can’t be undone.${open ? ' Its survey link stops working.' : ''}${n ? ' Export the answers first if you want to keep them.' : ''}`
        }
        confirmLabel={member ? 'Leave project' : 'Delete project'}
        onConfirm={() => void (member ? leave() : remove())}
      />
      <ImportCsvModal study={study} open={importing} onClose={() => setImporting(false)} />
    </>
  );
}

/** The four stages, always in view, each saying where it stands. */
function StageBar({ study }: { study: Study | undefined }) {
  const { pathname } = useLocation();
  const current = pathname.split('/')[3];
  const stages = projectStages(study);
  return (
    <nav aria-label="Project stages" className="mt-3 mb-8 no-print md:mb-10">
      <ol className="grid grid-cols-2 overflow-hidden rounded-[10px] border border-line-strong bg-surface lg:grid-cols-4">
        {stages.map((s, i) => {
          const active = s.id === current;
          const box = clsx(
            'relative flex h-full min-h-[60px] flex-col justify-center gap-0.5 px-4 py-2.5',
            i % 2 === 1 && 'border-l border-line',
            i === 2 && 'lg:border-l',
            i > 1 && 'border-t border-line lg:border-t-0',
            active ? 'bg-ink text-white' : 'text-ink',
          );
          const body = (
            <>
              <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                {s.label}
                {s.done && <Check size={14} strokeWidth={2.5} aria-label="Done" className={active ? 'text-white' : 'text-pine'} />}
              </span>
              <span className={clsx('truncate text-[13px] tabular', active ? 'text-white/80' : 'text-muted')}>{s.note}</span>
            </>
          );
          return (
            <li key={s.id} className="min-w-0">
              {study ? (
                <NavLink to={projectHref(study.id, s.id)} className={clsx(box, 'transition-colors focus-visible:-outline-offset-4', !active && 'hover:bg-sunken')}>
                  {body}
                </NavLink>
              ) : (
                <span aria-current={active ? 'page' : undefined} className={box}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ProjectShell() {
  const { id = '' } = useParams();
  const isNew = id === 'new';
  const study = useStore((s) => s.studies.find((x) => x.id === id));
  const navigate = useNavigate();
  if (!study && !isNew) return <NotFoundPage what="project" />;
  const home = study?.sample ? '/example' : '/projects';
  return (
    <div>
      <div className="flex min-h-10 items-center justify-between gap-3 no-print">
        <p className="flex min-w-0 items-center gap-2 text-[14px] text-muted">
          <Link to={home} className="shrink-0 underline-offset-4 hover:text-ink hover:underline">
            {study?.sample ? 'Example' : 'Projects'}
          </Link>
          <span aria-hidden>/</span>
          <span className="truncate font-semibold text-ink">{study?.name ?? 'New project'}</span>
          {study?.sample && <Badge tone="gray">Sample data</Badge>}
          {study && !study.sample && study.status === 'fielding' && (
            <Badge tone="active" dot pulse>
              Collecting
            </Badge>
          )}
        </p>
        {study && (
          <div className="flex shrink-0 items-center gap-1">
            <TeamButton key={study.id} study={study} />
            <ProjectMenu study={study} onDeleted={() => navigate(home, { replace: true })} />
          </div>
        )}
      </div>
      <StageBar study={study} />
      <Suspense fallback={<PageLoading />}>
        <Outlet context={{ study }} />
      </Suspense>
    </div>
  );
}

/**
 * A stage that has nothing to show yet: what it will hold, how it looks when filled, and one thing to do.
 */
export function StageTeaser({ title, body, action, exampleTo, children }: { title: string; body: ReactNode; action: ReactNode; exampleTo: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
      <div>
        <h1 className="font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]">{title}</h1>
        <div className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-ink-2">{body}</div>
        <div className="mt-6">{action}</div>
      </div>
      <figure className="rounded-[10px] border border-line bg-surface p-5 md:p-6">
        <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
          <span className="font-semibold">What it looks like with answers</span>
          <Link to={exampleTo} className="font-semibold text-pine underline underline-offset-4">
            Open the example
          </Link>
        </figcaption>
        {children}
        <p className="mt-4 text-[13px] text-muted">Sample data for an invented company.</p>
      </figure>
    </div>
  );
}
