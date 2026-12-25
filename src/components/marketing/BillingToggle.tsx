import clsx from 'clsx';
import type { Billing } from '../../data/pricing';

export function BillingToggle({ value, onChange, dark = false }: { value: Billing; onChange: (b: Billing) => void; dark?: boolean }) {
  return (
    <div
      role="radiogroup"
      aria-label="Billing period"
      className={clsx('inline-flex rounded-[10px] border p-1', dark ? 'border-white/20 bg-white/5' : 'border-line-strong bg-surface')}
    >
      {(
        [
          ['monthly', 'Monthly'],
          ['annual', 'Yearly, 20% off'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={clsx(
            'press h-9 rounded-[7px] px-4 text-[13.5px] font-semibold whitespace-nowrap',
            value === id
              ? dark
                ? 'bg-white text-ink'
                : 'bg-pine text-white'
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
