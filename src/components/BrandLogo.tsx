interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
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
        className={`${SIZE_MAP[size]} shrink-0 object-contain drop-shadow-[0_0_14px_rgba(0,229,255,0.35)]`}
        loading="eager"
        decoding="async"
      />
      {showWordmark && (
        <span className="font-display text-lg font-bold tracking-[0.16em] text-white">
          NULL<span className="text-[#00E5FF]">GATE</span>
        </span>
      )}
    </span>
  );
}
