import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LANG_LIST, useI18n, type Lang } from '../lib/i18n';

interface LanguageSwitcherProps {
  compact?: boolean;
  align?: 'start' | 'end';
}

export function LanguageSwitcher({
  compact = false,
  align = 'end',
}: LanguageSwitcherProps) {
  const { lang, meta, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelect = (code: Lang) => {
    setLang(code);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        className="font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-slate-100 transition hover:border-[#00E5FF]/45 hover:bg-white/[0.07]"
      >
        <Globe className="h-3.5 w-3.5 text-[#00E5FF]" />
        <span>{compact ? meta.short : meta.nativeName}</span>
        <ChevronDown
          className={`h-3 w-3 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#00E5FF]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`glass-nav absolute top-full z-50 mt-2 w-44 overflow-hidden rounded-2xl p-1.5 shadow-2xl shadow-black/80 ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          {LANG_LIST.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleSelect(item.code)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  active
                    ? 'bg-[#00E5FF]/15 font-semibold text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono-tech w-6 text-[10px] font-bold text-[#00E5FF]">
                    {item.short}
                  </span>
                  <span>{item.nativeName}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-[#10B981]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
