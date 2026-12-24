import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AR } from './locales/ar';
import { EN } from './locales/en';
import { FR } from './locales/fr';
import { HI } from './locales/hi';
import { RU } from './locales/ru';
import { LANG_LIST, LANG_MAP, type Lang, type LangMeta, type Translations } from './locales/types';
import { ZH } from './locales/zh';

export { LANG_LIST, LANG_MAP };
export type { Lang, LangMeta, Translations };

const DICT: Record<Lang, Translations> = {
  ru: RU,
  ar: AR,
  en: EN,
  fr: FR,
  zh: ZH,
  hi: HI,
};

const VALID_LANGS = new Set<string>(['ru', 'ar', 'en', 'fr', 'zh', 'hi']);

interface I18nContextValue {
  lang: Lang;
  meta: LangMeta;
  dir: 'ltr' | 'rtl';
  localeTag: string;
  setLang: (lang: Lang) => void;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('ng_lang');
      if (saved && VALID_LANGS.has(saved)) return saved as Lang;
    } catch {
      // ignore storage errors
    }
    return 'ru';
  });

  const meta = LANG_MAP[lang];

  useEffect(() => {
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      localStorage.setItem('ng_lang', lang);
    } catch {
      // ignore
    }
  }, [lang, meta]);

  const setLang = (next: Lang) => {
    if (VALID_LANGS.has(next)) setLangState(next);
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        meta,
        dir: meta.dir,
        localeTag: meta.localeTag,
        setLang,
        t: DICT[lang],
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
