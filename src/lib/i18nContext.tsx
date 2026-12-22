import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ensureLanguageBundle,
  getBuiltinDict,
  loadCachedTranslations,
  loadSavedLanguageCode,
  resolveString,
  saveLanguageCode,
  type I18nKey,
  type TranslationDict,
} from './i18n';
import { getLanguageOption, type LanguageOption } from './languages';
import { setVoiceLanguage } from './voice';

interface LanguageContextValue {
  language: LanguageOption;
  languageCode: string;
  isTranslating: boolean;
  setLanguage: (code: string) => Promise<LanguageOption>;
  t: (key: I18nKey, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [languageCode, setLanguageCode] = useState<string>(() => loadSavedLanguageCode());
  const [dict, setDict] = useState<TranslationDict>(() => {
    const initial = loadSavedLanguageCode();
    return { ...getBuiltinDict(initial), ...loadCachedTranslations(initial) };
  });
  const [isTranslating, setIsTranslating] = useState(false);

  const language = useMemo(() => getLanguageOption(languageCode), [languageCode]);

  // Apply document lang/dir and TTS voice locale whenever language changes
  useEffect(() => {
    document.documentElement.lang = language.mapsLang;
    document.documentElement.dir = language.rtl ? 'rtl' : 'ltr';
    setVoiceLanguage(language.speechLang);
  }, [language]);

  // Fetch missing translated keys in the background on mount if a non-bundled language was saved
  useEffect(() => {
    let active = true;
    if (language.code === 'es' || language.code === 'en') return;
    ensureLanguageBundle(language.code)
      .then((bundle) => {
        if (active) setDict(bundle);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [language.code]);

  const setLanguage = useCallback(async (nextCode: string): Promise<LanguageOption> => {
    const opt = getLanguageOption(nextCode);
    saveLanguageCode(opt.code);
    setLanguageCode(opt.code);
    setVoiceLanguage(opt.speechLang);
    document.documentElement.lang = opt.mapsLang;
    document.documentElement.dir = opt.rtl ? 'rtl' : 'ltr';

    // Immediately show built-in/cached dictionary with zero delay
    const immediate = { ...getBuiltinDict(opt.code), ...loadCachedTranslations(opt.code) };
    setDict(immediate);

    if (opt.code !== 'es' && opt.code !== 'en' && !opt.code.startsWith('es-') && !opt.code.startsWith('en-')) {
      setIsTranslating(true);
      try {
        const bundle = await ensureLanguageBundle(opt.code);
        setDict(bundle);
      } finally {
        setIsTranslating(false);
      }
    }
    return opt;
  }, []);

  const t = useCallback(
    (key: I18nKey, vars?: Record<string, string | number>) =>
      resolveString(language.code, dict, key, vars),
    [language.code, dict]
  );

  const value = useMemo(
    () => ({
      language,
      languageCode: language.code,
      isTranslating,
      setLanguage,
      t,
    }),
    [language, isTranslating, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
