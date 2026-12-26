import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, Loader2, Search, X } from 'lucide-react';
import { ALL_LANGUAGES, type LanguageOption } from '../lib/languages';
import { useLanguage } from '../lib/i18nContext';

interface LanguageModalProps {
  open: boolean;
  onClose: () => void;
  onSelected?: (lang: LanguageOption) => void;
}

export function LanguageModal({ open, onClose, onSelected }: LanguageModalProps) {
  const { language, isTranslating, setLanguage, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [selectingCode, setSelectingCode] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!q) return ALL_LANGUAGES;
    return ALL_LANGUAGES.filter((lang) => {
      const hay = `${lang.nativeName} ${lang.name} ${lang.code} ${lang.speechLang}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
  }, [query]);

  if (!open) return null;

  const handlePick = async (lang: LanguageOption) => {
    setSelectingCode(lang.code);
    try {
      const chosen = await setLanguage(lang.code);
      onSelected?.(chosen);
      onClose();
    } finally {
      setSelectingCode(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-2.5 sm:p-5 bg-slate-950/42 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="liquid-glass-strong glass-sheen w-full max-w-lg xl:max-w-2xl rounded-3xl overflow-hidden sheet-enter flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-900/8 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight truncate">
                {t('changeLanguage')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('allLanguagesCount', { count: ALL_LANGUAGES.length })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 py-3 border-b border-slate-900/8 dark:border-white/10">
          <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-2xl bg-white/75 dark:bg-slate-900/75 border border-slate-900/12 dark:border-white/15 focus-within:ring-2 focus-within:ring-sky-500/45">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchLanguage')}
              aria-label={t('searchLanguage')}
              className="w-full bg-transparent outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Language list */}
        <div className="p-3 overflow-y-auto glass-scroll flex-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5 content-start">
          {filtered.map((lang) => {
            const active = lang.code === language.code;
            const loadingThis = selectingCode === lang.code && isTranslating;
            return (
              <button
                key={lang.code}
                type="button"
                disabled={selectingCode !== null}
                onClick={() => void handlePick(lang)}
                className={`btn-3d rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left min-h-[54px] transition-all ${
                  active
                    ? 'btn-3d-primary'
                    : 'btn-3d-glass hover:ring-1 hover:ring-sky-500/35'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold leading-tight truncate">
                    {lang.nativeName}
                  </div>
                  <div
                    className={`text-[11px] truncate mt-0.5 ${
                      active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lang.name} · <span className="font-mono-num uppercase">{lang.code}</span>
                  </div>
                </div>
                {loadingThis ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : active ? (
                  <Check className="w-4.5 h-4.5 shrink-0" />
                ) : null}
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('noMatches', { q: query.trim() })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
