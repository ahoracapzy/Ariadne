import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createT, LANGS, type Lang, type T } from '../shared/i18n';

interface Ctx {
  t: T;
  lang: Lang;
  setLang: (l: Lang) => void;
}
const I18n = createContext<Ctx | null>(null);

export function useT(): T {
  const c = useContext(I18n);
  if (!c) throw new Error('useT outside provider');
  return c.t;
}
export function useLang(): Ctx {
  const c = useContext(I18n);
  if (!c) throw new Error('useLang outside provider');
  return c;
}

export function I18nProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const t = useMemo(() => createT(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
  }, [lang, t.dir]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    void window.ariadne.setPrefs({ language: l });
  }, []);
  const value = useMemo(() => ({ t, lang, setLang }), [t, lang, setLang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

/** Language picker. Names are shown in each language's own script so people can always find theirs. */
export function LanguageSelect({ id, compact }: { id?: string; compact?: boolean }) {
  const { t, lang, setLang } = useLang();
  return (
    <label className={`field${compact ? ' field-compact' : ''}`}>
      <span className="field-label">{t('c.language')}</span>
      <select id={id} className="input" value={lang} onChange={(e) => setLang(e.target.value as Lang)} data-annot="language-select">
        {LANGS.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
