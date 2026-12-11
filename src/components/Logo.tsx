import clsx from 'clsx';

/** A bowl of porridge, steaming: the one that's just right. */
export function LogoMark({ size = 30, className, inverse }: { size?: number; className?: string; inverse?: boolean }) {
  const bowl = inverse ? '#ffd447' : '#1b1a33';
  const rim = inverse ? '#fff3c4' : '#f2a900';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M10 9.5c1.4-1.5 1.4-2.7 0-4M16 9.5c1.4-1.5 1.4-2.7 0-4M22 9.5c1.4-1.5 1.4-2.7 0-4" stroke={bowl} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <ellipse cx="16" cy="14.5" rx="13.5" ry="3" fill={rim} />
      <path d="M2.5 14.5h27c0 7.2-6 13-13.5 13S2.5 21.7 2.5 14.5z" fill={bowl} />
    </svg>
  );
}

export function Logo({ className, compact, inverse }: { className?: string; compact?: boolean; inverse?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2', className)}>
      <LogoMark inverse={inverse} />
      {!compact && (
        <span className={clsx('font-display text-[23px] leading-none font-extrabold tracking-[-0.03em]', inverse ? 'text-canvas' : 'text-ink')}>
          Goldilocks
        </span>
      )}
    </div>
  );
}
