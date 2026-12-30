import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { plansNow, type Plan } from '../../data/pricing';
import { useCloud } from '../../lib/cloud';
import { useSwitchedOn } from '../../lib/switchedOn';
import { NEW_PROJECT } from '../../logic/project';
import { TeamAction } from '../TeamAction';

const button = 'press flex h-11 items-center justify-center rounded-[10px] text-[15px] font-semibold';
const quiet = `${button} border border-line-strong bg-surface text-ink hover:border-ink`;

function Action({ id, notYet }: { id: Plan['id']; notYet: boolean }) {
  const hasAccount = useCloud((s) => !!s.account);
  if (id === 'team') return <TeamAction />;
  if (id === 'project')
    return (
      <>
        <Link to={NEW_PROJECT} className={`${button} bg-pine text-white hover:bg-pine-deep`}>
          Start a project
        </Link>
        <p className="mt-2 text-[14px] leading-snug text-muted">{notYet ? 'Nothing to pay for now.' : 'You pay when the recommendation is ready.'}</p>
      </>
    );
  return (
    <>
      <Link to={hasAccount ? '/projects' : '/start?plan=free'} className={quiet}>
        {hasAccount ? 'Open your projects' : 'Create a free account'}
      </Link>
      <p className="mt-2 text-[14px] leading-snug text-muted">No card, no time limit.</p>
    </>
  );
}

/** The three plans side by side. On a tablet each one lies flat, with its list next to its price. */
export function PlanGrid() {
  const on = useSwitchedOn();
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {plansNow(on).map((p) => (
        <section
          key={p.id}
          aria-label={p.name}
          className={clsx(
            'flex flex-col rounded-[10px] border bg-surface p-6 md:max-lg:grid md:max-lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:max-lg:grid-rows-[1fr_auto] md:max-lg:gap-x-10',
            p.id === 'project' ? 'border-pine' : 'border-line',
          )}
        >
          <div>
            <h3 className="flex items-center justify-between gap-3 font-display text-[22px] leading-none text-brand-900">
              {p.name}
              {p.id === 'project' && on.notYet && <span className="rounded-[6px] bg-brand-100 px-2 py-1 font-sans text-[13px] leading-none font-semibold text-pine">Free for now</span>}
            </h3>
            <p className="mt-5 flex items-baseline gap-2">
              <span className="font-display text-[40px] leading-none tabular text-ink">${p.price}</span>
              <span className="text-[15px] text-muted">{p.unit}</span>
            </p>
            <p className="mt-1.5 min-h-[1.5em] text-[14px] text-muted">{p.also}</p>
            <p className="mt-3 text-[15.5px] leading-relaxed text-ink-2 lg:min-h-[3.3em]">{p.blurb}</p>
          </div>
          <ul className="mt-5 space-y-2.5 text-[15px] leading-snug md:max-lg:col-start-2 md:max-lg:row-span-2 md:max-lg:row-start-1 md:max-lg:mt-0">
            {p.features.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check size={16} className="mt-0.5 shrink-0 text-pine" strokeWidth={2.5} aria-hidden />
                <span className="text-ink-2">{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-7">
            <Action id={p.id} notYet={on.notYet} />
          </div>
        </section>
      ))}
    </div>
  );
}
