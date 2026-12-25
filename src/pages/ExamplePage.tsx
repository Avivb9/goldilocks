import { ArrowRight, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { SAMPLE_COMPANY } from '../data/seed';
import { hasRange, homeStage, NEW_PROJECT, projectHref, projectStatus } from '../logic/project';
import { useStore } from '../store/useStore';
import { rangeText } from './ProjectsPage';

/** The finished example, kept apart from a person's own work. */
export function ExamplePage() {
  const samples = useStore((s) => s.studies).filter((s) => s.sample);
  const resetSampleData = useStore((s) => s.resetSampleData);
  const navigate = useNavigate();
  const finished = samples.find(hasRange);
  return (
    <div>
      <h1 className="max-w-[20ch] font-display text-[clamp(30px,3.6vw,48px)] leading-[1.1] tracking-[-0.03em]">A finished example to look around in</h1>
      <p className="mt-3 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">
        {SAMPLE_COMPANY} is an invented company and its answers are simulated. Change anything you like. Nothing here mixes with your own projects.
      </p>
      {finished && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" iconRight={<ArrowRight size={16} />} onClick={() => navigate(projectHref(finished.id, 'range'))}>
            Open the finished project
          </Button>
          <Button size="lg" icon={<Plus size={16} />} onClick={() => navigate(NEW_PROJECT)}>
            Start my own
          </Button>
        </div>
      )}
      <ul className="mt-9 border-t border-line-strong">
        {samples.map((s) => (
          <li key={s.id} className="relative grid gap-x-6 gap-y-1 border-b border-line py-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,0.8fr)] md:items-center">
            <div className="min-w-0">
              <Link to={projectHref(s.id, homeStage(s))} className="text-[17px] font-semibold underline-offset-4 after:absolute after:inset-0 hover:underline">
                {s.name}
              </Link>
              <p className="mt-0.5 text-[14px] text-muted">{s.description}</p>
            </div>
            <p className="text-[14px] text-ink-2 tabular">{projectStatus(s)}</p>
            <p className="text-[15px] font-semibold tabular">{rangeText(s) ?? ''}</p>
          </li>
        ))}
      </ul>
      {samples.length < 3 && (
        <p className="mt-6 text-[15px] text-ink-2">
          You removed part of the example.{' '}
          <button className="font-semibold text-pine underline underline-offset-4" onClick={() => resetSampleData()}>
            Bring it back
          </button>
        </p>
      )}
    </div>
  );
}
