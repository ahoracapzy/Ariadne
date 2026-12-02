import type { Lang } from '../i18n';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import { pt } from './pt';
import { ru } from './ru';
import { tr } from './tr';
import { ar } from './ar';
import { zh } from './zh';

export type Catalog = Record<string, string>;
export const catalogs: Record<Lang, Catalog> = { en, es, fr, de, pt, ru, tr, ar, zh };
