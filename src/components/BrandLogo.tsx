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
      <img
        src="/icons/logo.png"
        alt="NULLGATE"
        className={`${SIZE_MAP[size]} shrink-0 object-contain`}
        loading="eager"
        decoding="async"
      />
      {showWordmark && (
        <span className="font-display text-[15px] font-semibold tracking-[0.16em] text-white">
          NULLGATE
        </span>
      )}
    </span>
  );
}
