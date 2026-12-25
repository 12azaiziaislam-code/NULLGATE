interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-11 w-11',
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span className="relative inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.11] bg-white/[0.03] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        <img
          src="/icons/logo.png"
          alt="NULLGATE"
          className={`${SIZE_MAP[size]} shrink-0 object-contain`}
          loading="eager"
          decoding="async"
        />
      </span>
      {showWordmark && (
        <span className="font-display text-[15.5px] font-bold tracking-[-0.025em] text-white">
          NULLGATE
        </span>
      )}
    </span>
  );
}
