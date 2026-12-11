import clsx from 'clsx';
import type { Billing } from '../../data/pricing';

export function BillingToggle({ value, onChange, dark = false }: { value: Billing; onChange: (b: Billing) => void; dark?: boolean }) {
  return (
    <div
      role="radiogroup"
      aria-label="Billing period"
      className={clsx('inline-flex rounded-full p-1 ring-2 ring-inset', dark ? 'bg-white/5 ring-white/20' : 'bg-surface ring-ink')}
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
            'press h-9 rounded-full px-4 text-[13.5px] font-semibold whitespace-nowrap',
            value === id
              ? dark
                ? 'bg-gilt-bright text-ink'
                : 'bg-ink text-gilt-bright'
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
