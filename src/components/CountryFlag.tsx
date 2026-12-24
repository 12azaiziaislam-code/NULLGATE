import { useState } from 'react';

interface CountryFlagProps {
  code?: string | null;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps['size']>, string> = {
  xs: 'h-3.5 w-5 rounded-[3px]',
  sm: 'h-4 w-[22px] rounded-[3px]',
  md: 'h-5 w-7 rounded-[4px]',
  lg: 'h-7 w-10 rounded-[5px]',
};

/**
 * Strips leading Unicode regional-indicator flag emoji (e.g. "🇺🇸 ") so Windows Chrome
 * never renders duplicate ASCII letters like "US US United States".
 */
export function stripLeadingFlagEmoji(text: string): string {
  return text.replace(/^(?:[\u{1F1E6}-\u{1F1FF}]{2}|🌐)\s*/u, '').trim();
}

export function CountryFlag({
  code,
  name,
  size = 'md',
  className = '',
}: CountryFlagProps) {
  const [failed, setFailed] = useState(false);
  const normalized = (code || '').trim().toLowerCase();
  const isValidIso = /^[a-z]{2}$/.test(normalized);

  if (!isValidIso || failed) {
    return (
      <span
        dir="ltr"
        title={name || code || 'Unknown'}
        className={`font-mono-tech inline-flex shrink-0 items-center justify-center border border-white/15 bg-white/[0.06] text-[9px] font-semibold uppercase text-slate-200 ${SIZE_CLASSES[size]} ${className}`}
      >
        {(code || '??').slice(0, 2).toUpperCase()}
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden bg-[#17233D] shadow-[0_2px_6px_rgba(0,0,0,0.45)] ring-1 ring-white/15 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={`/flags/${normalized}.svg`}
        alt={name || normalized.toUpperCase()}
        title={name || normalized.toUpperCase()}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
