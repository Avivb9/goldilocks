import clsx from 'clsx';

/** A bidder's paddle: oval blade with the house initial, short handle. */
export function LogoMark({ size = 28, className, inverse }: { size?: number; className?: string; inverse?: boolean }) {
  const blade = inverse ? '#d6a73c' : '#132e4c';
  const numeral = inverse ? '#08172a' : '#ecc463';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="14.25" y="20" width="3.5" height="11" rx="1.2" fill={blade} />
      <ellipse cx="16" cy="12.5" rx="11" ry="11.5" fill={blade} />
      <ellipse cx="16" cy="12.5" rx="8.6" ry="9.1" fill="none" stroke={numeral} strokeWidth="0.9" opacity="0.55" />
      <text x="16" y="17.2" textAnchor="middle" fontFamily="'Libre Caslon Display', Georgia, serif" fontSize="13.5" fill={numeral}>
        G
      </text>
    </svg>
  );
}

export function Logo({ className, compact, inverse }: { className?: string; compact?: boolean; inverse?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <LogoMark inverse={inverse} />
      {!compact && (
        <span className={clsx('font-display text-[22px] leading-none tracking-[-0.01em]', inverse ? 'text-white' : 'text-brand-900')}>
          Goldilocks
        </span>
      )}
    </div>
  );
}
