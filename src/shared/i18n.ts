import { catalogs } from './locales';

export const LANGS = [
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'es', name: 'Español', dir: 'ltr' },
  { code: 'fr', name: 'Français', dir: 'ltr' },
  { code: 'de', name: 'Deutsch', dir: 'ltr' },
  { code: 'pt', name: 'Português (Brasil)', dir: 'ltr' },
  { code: 'ru', name: 'Русский', dir: 'ltr' },
  { code: 'tr', name: 'Türkçe', dir: 'ltr' },
  { code: 'ar', name: 'العربية', dir: 'rtl' },
  { code: 'zh', name: '简体中文', dir: 'ltr' },
] as const;

export type Lang = (typeof LANGS)[number]['code'];
export const LANG_CODES = LANGS.map((l) => l.code) as [Lang, ...Lang[]];
export type Vars = Record<string, string | number>;

export interface T {
  (key: string, vars?: Vars): string;
  /** True when the English catalog defines this key (used for optional texts such as placeholders). */
  has(key: string): boolean;
  lang: Lang;
  dir: 'ltr' | 'rtl';
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Picks a supported language from a system locale such as "tr-TR" or "pt_BR". */
export function matchLocale(locale: string | undefined): Lang {
  const primary = (locale ?? 'en').toLowerCase().replace('_', '-').split('-')[0];
  return (LANG_CODES as string[]).includes(primary ?? '') ? (primary as Lang) : 'en';
}

export function createT(lang: Lang): T {
  const en = catalogs.en;
  const cat = catalogs[lang] ?? en;
  const fn = ((key: string, vars?: Vars) => {
    const raw = cat[key] ?? en[key] ?? key;
    return vars ? raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : raw;
  }) as T;
  fn.has = (key: string) => key in en;
  fn.lang = lang;
  fn.dir = LANGS.find((l) => l.code === lang)?.dir ?? 'ltr';
  return fn;
}
