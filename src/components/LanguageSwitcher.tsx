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
        className="font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
      >
        <Globe className="h-3.5 w-3.5 text-slate-300" />
        <span>{compact ? meta.short : meta.nativeName}</span>
        <ChevronDown
          className={`h-3 w-3 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180 text-zinc-200' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute top-full z-50 mt-2 w-44 overflow-hidden rounded-xl border border-white/[0.1] bg-[#17233D]/98 p-1 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.95)] backdrop-blur-md ${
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
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                  active
                    ? 'bg-white/[0.08] font-semibold text-white'
                    : 'text-slate-300 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="font-mono-tech w-5 text-[10px] font-semibold text-slate-400">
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
