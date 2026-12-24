import clsx from 'clsx';

/** A spirit level: a rounded bar with the bubble in the middle. */
export function LogoMark({ size = 30, className, inverse }: { size?: number; className?: string; inverse?: boolean }) {
  const body = inverse ? '#f5f8f6' : '#14532d';
  const glass = inverse ? '#14532d' : '#f5f8f6';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill={body} />
      <rect x="4" y="11" width="24" height="10" rx="5" fill={glass} />
      <path d="M10.5 11v10M21.5 11v10" stroke={body} strokeWidth="1.6" />
      <rect x="12.5" y="13" width="7" height="6" rx="3" fill={body} />
    </svg>
  );
}

export function Logo({ className, compact, inverse }: { className?: string; compact?: boolean; inverse?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <LogoMark inverse={inverse} />
      {!compact && (
        <span className={clsx('font-display text-[22px] leading-none font-bold tracking-[-0.03em]', inverse ? 'text-canvas' : 'text-ink')}>
          Goldilocks
        </span>
      )}
    </div>
  );
}
