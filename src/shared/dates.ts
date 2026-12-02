import type { T } from './i18n';
import type { Entry, SectionId, Vault } from './schema';

/** The optional date fields. Values are stored as plain YYYY-MM-DD text. */
export const DATE_FIELDS: Array<{ section: SectionId; key: string }> = [
  { section: 'documents', key: 'expires' },
  { section: 'accounts', key: 'renews' },
  { section: 'bills', key: 'due' },
];

export function isValidDate(s: string | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Whole days from today (local calendar day) to the date. Negative means it has passed. */
export function daysUntil(date: string, now = new Date()): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}

export interface DatedItem {
  section: SectionId;
  key: string;
  entry: Entry;
  date: string;
  days: number;
}

/** Every entry that has a valid date, soonest first. */
export function datedItems(vault: Vault, now = new Date()): DatedItem[] {
  const out: DatedItem[] = [];
  for (const { section, key } of DATE_FIELDS) {
    for (const entry of vault.sections[section]) {
      const date = entry.values[key];
      if (isValidDate(date)) out.push({ section, key, entry, date, days: daysUntil(date, now) });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

/** What to show under "Coming up": things that ended in the last 30 days, and things due within the window. */
export function comingUp(vault: Vault, now = new Date(), windowDays = 90, pastDays = 30): DatedItem[] {
  return datedItems(vault, now).filter((i) => i.days <= windowDays && i.days >= -pastDays);
}

/** "Today", "Tomorrow", "In 12 days", "3 days ago". */
export function dueText(t: T, days: number): string {
  if (days === 0) return t('dt.today');
  if (days === 1) return t('dt.tomorrow');
  return days > 1 ? t('dt.in', { n: days }) : t('dt.ago', { n: -days });
}
