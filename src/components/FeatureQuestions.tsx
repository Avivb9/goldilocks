import clsx from 'clsx';
import { Check } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { AskedFeature } from '../logic/types';

export interface Picks {
  must: string[];
  extra: string[];
}
export const NO_PICKS: Picks = { must: [], extra: [] };

/** The two questions about features, after the four about price. The same in the survey and in its preview. */
export function FeatureQuestions({ features, picks, onChange, idPrefix, size = 'md' }: { features: AskedFeature[]; picks: Picks; onChange: Dispatch<SetStateAction<Picks>>; idPrefix: string; size?: 'sm' | 'md' }) {
  const toggle = (k: keyof Picks, id: string) => onChange((p) => ({ ...p, [k]: p[k].includes(id) ? p[k].filter((x) => x !== id) : [...p[k], id] }));
  return (
    <div className={size === 'md' ? 'space-y-6' : 'space-y-4'}>
      {(['must', 'extra'] as const).map((k, i) => (
        <div key={k} role="group" aria-labelledby={`${idPrefix}-${k}`}>
          <div id={`${idPrefix}-${k}`} className={clsx('mb-2 leading-snug text-ink', size === 'md' ? 'text-[14px]' : 'text-[13.5px]')}>
            <span className="mr-1 text-faint">{i + 5}.</span>
            {k === 'must' ? 'Which of these must be included for you to buy it?' : 'Which of these would you pay extra for?'} <span className="text-muted">Pick any, or none.</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {features.map((f) => {
              const on = picks[k].includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(k, f.id)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-[10px] border text-left transition-colors',
                    size === 'md' ? 'min-h-11 px-3.5 py-2 text-[14px]' : 'min-h-8 px-2.5 py-1 text-[12.5px]',
                    on ? 'border-pine bg-brand-100 font-semibold text-brand-900' : 'border-line-strong text-ink-2 hover:border-brand-400',
                  )}
                >
                  {on && <Check size={size === 'md' ? 15 : 13} aria-hidden />}
                  {f.name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
