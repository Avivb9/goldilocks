import clsx from 'clsx';
import type { Billing } from '../../data/pricing';

export function BillingToggle({ value, onChange, dark = false }: { value: Billing; onChange: (b: Billing) => void; dark?: boolean }) {
  return (
    <div
      role="radiogroup"
      aria-label="Billing period"
      className={clsx('inline-flex rounded-[3px] p-1 ring-1 ring-inset', dark ? 'bg-white/5 ring-white/20' : 'bg-canvas ring-line-strong')}
    >
      {(
        [
          ['monthly', 'Monthly'],
          ['annual', 'Yearly, 2 months free'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={clsx(
            'press h-9 rounded-[2px] px-3.5 text-[13.5px] font-semibold whitespace-nowrap',
            value === id
              ? dark
                ? 'bg-gilt text-brand-950'
                : 'bg-brand-900 text-white'
              : dark
                ? 'text-brand-200 hover:text-white'
                : 'text-muted hover:text-ink',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
