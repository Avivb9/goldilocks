import { ArrowRight, Plus, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ProjectMenu } from '../components/project';
import { RangeStrip } from '../components/RangeStrip';
import { Button, Input } from '../components/ui';
import { money, relativeTime } from '../logic/format';
import { hasRange, homeStage, memosWithoutProject, NEW_PROJECT, projectHref, projectStatus, rangeOf } from '../logic/project';
import type { Study } from '../logic/types';
import { MIN_ANSWERS } from '../logic/vanWestendorp';
import { useStore } from '../store/useStore';

const h1 = 'font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]';

export const rangeText = (s: Study) => {
  const r = rangeOf(s);
  return hasRange(s) ? `${money(r.pmc, s.currency)} to ${money(r.pme, s.currency)}` : null;
};

/** The line under the name: what the product is, or its name when the project is called something else. */
const subtitle = (s: Study) => s.about || (s.product.trim() !== s.name.trim() ? s.product : '');

export function ProjectList({ projects }: { projects: Study[] }) {
  return (
    <ul className="border-t border-line-strong">
      {projects.map((s) => (
        <li key={s.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line py-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <Link to={projectHref(s.id, homeStage(s))} className="text-[17px] font-semibold underline-offset-4 after:absolute after:inset-y-0 after:left-0 after:right-12 hover:underline">
              {s.name}
            </Link>
            {subtitle(s) && <p className="mt-0.5 truncate text-[14px] text-muted">{subtitle(s)}</p>}
            {s.team && (
              <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-muted">
                <Users size={14} aria-hidden /> <span className="truncate">{s.team.role === 'owner' ? 'Shared with others' : s.team.owner ? `Shared by ${s.team.owner}` : 'Shared with you'}</span>
              </p>
            )}
          </div>
          <p className="col-start-1 mt-1.5 text-[14px] text-ink-2 tabular md:col-start-auto md:mt-0">{projectStatus(s)}</p>
          <p className="col-start-1 text-[15px] tabular md:col-start-auto">
            {rangeText(s) ? <span className="font-semibold">{rangeText(s)}</span> : <span className="hidden text-muted md:inline">No range yet</span>}
            <span className="hidden text-[13px] text-muted md:block">Changed {relativeTime(s.updatedAt)}</span>
          </p>
          <div className="relative z-10 col-start-2 row-start-1 md:col-start-auto md:row-start-auto">
            <ProjectMenu study={s} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ProjectsPage() {
  const studies = useStore((s) => s.studies);
  const memos = useStore((s) => s.memos);
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const own = useMemo(() => [...studies.filter((s) => !s.sample)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [studies]);
  const example = studies.find((s) => s.sample && hasRange(s));
  const words = q.trim().toLowerCase();
  const shown = own.filter((s) => `${s.name} ${s.product}`.toLowerCase().includes(words));
  const orphans = memosWithoutProject(memos, studies);

  if (own.length === 0)
    return (
      <div className="pt-2 md:pt-6">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
          <div>
            <h1 className={h1}>Find the price your buyers will accept</h1>
            <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">
              Say what you are pricing and you get a four-question survey to send. From {MIN_ANSWERS} answers, Goldilocks shows the range buyers accept and writes the recommendation.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Button variant="primary" size="lg" icon={<Plus size={17} />} onClick={() => navigate(NEW_PROJECT)}>
                Start a project
              </Button>
              {example && (
                <Link to={projectHref(example.id, 'range')} className="inline-flex min-h-11 items-center gap-1.5 text-[16px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-pine">
                  See a finished example <ArrowRight size={16} />
                </Link>
              )}
            </div>
            <p className="mt-4 text-[14px] text-muted">Already ran a price survey somewhere else? Start a project and import the answers as a CSV.</p>
          </div>
          {example && (
            <div className="rounded-[10px] border border-line bg-surface p-5 md:p-7">
              <p className="text-[18px] leading-snug font-semibold">
                Buyers accept {rangeText(example)} a month. Start at {money(rangeOf(example).opp, example.currency)}.
              </p>
              <RangeStrip className="mt-5" rows={[{ label: 'All buyers', low: rangeOf(example).pmc!, high: rangeOf(example).pme!, best: rangeOf(example).opp! }]} price={Math.round(rangeOf(example).opp!)} currency={example.currency} />
              <p className="mt-4 text-[13px] text-muted">This is what you end up with. Sample data for an invented company.</p>
            </div>
          )}
        </div>
        <Orphans memos={orphans} />
      </div>
    );

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <h1 className={h1}>Projects</h1>
        <div className="flex flex-wrap items-center gap-3">
          {own.length > 5 && (
            <label className="relative block">
              <span className="sr-only">Find a project</span>
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a project" className="h-10 pl-9 sm:w-60" />
            </label>
          )}
          <Button variant="primary" size="lg" icon={<Plus size={17} />} onClick={() => navigate(NEW_PROJECT)}>
            New project
          </Button>
        </div>
      </div>
      {shown.length > 0 ? (
        <ProjectList projects={shown} />
      ) : (
        <p className="border-y border-line py-8 text-[15px] text-ink-2">
          No project matches “{q.trim()}”.{' '}
          <button className="font-semibold text-pine underline underline-offset-4" onClick={() => setQ('')}>
            Show all projects
          </button>
        </p>
      )}
      <Orphans memos={orphans} />
    </div>
  );
}

/** Texts whose project was deleted. Nothing a person wrote disappears, so they stay reachable here. */
function Orphans({ memos }: { memos: { id: string; title: string; updatedAt: string }[] }) {
  if (!memos.length) return null;
  return (
    <section className="mt-14">
      <h2 className="font-display text-[22px] leading-tight">Texts from deleted projects</h2>
      <ul className="mt-3 border-t border-line">
        {memos.map((m) => (
          <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-3">
            <Link to={`/texts/${m.id}`} className="text-[15px] font-semibold underline-offset-4 hover:underline">
              {m.title}
            </Link>
            <span className="text-[13px] text-muted">Changed {relativeTime(m.updatedAt)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
