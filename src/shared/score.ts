import type { Entry, SectionId, Vault } from './schema';

export interface Check {
  id: string;
  done: boolean;
  /** Where the person should go to fix it. */
  target: SectionId | 'review' | 'export' | 'name';
}

const has = (e: Entry, k: string) => (e.values[k] ?? '').trim().length > 0;

/** An entry counts once the thing is named and says where it is or how to reach it. */
export function isEntryComplete(section: SectionId, e: Entry): boolean {
  switch (section) {
    case 'contacts':
      return has(e, 'name') && (has(e, 'phone') || has(e, 'email'));
    case 'documents':
      return has(e, 'document') && has(e, 'location');
    case 'belongings':
      return has(e, 'item') && has(e, 'location');
    case 'accounts':
      return has(e, 'name') && has(e, 'access');
    case 'devices':
      return has(e, 'device') && has(e, 'unlock');
    case 'bills':
      return has(e, 'name') && has(e, 'action');
    case 'wishes':
      return has(e, 'topic') && has(e, 'details');
  }
}

export const REVIEW_INTERVAL_DAYS = 90;

export function daysSince(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / 86_400_000);
}

export function needsReview(vault: Vault, now = new Date()): boolean {
  const d = daysSince(vault.reviewedAt, now);
  return d === null || d >= REVIEW_INTERVAL_DAYS;
}

export function evaluate(vault: Vault, now = new Date()): { percent: number; checks: Check[] } {
  const done = (s: SectionId, min: number) => vault.sections[s].filter((e) => isEntryComplete(s, e)).length >= min;
  const review = daysSince(vault.reviewedAt, now);

  const checks: Check[] = [
    { id: 'name', done: vault.ownerName.trim().length > 0, target: 'name' },
    { id: 'contacts', done: done('contacts', 2), target: 'contacts' },
    { id: 'documents', done: done('documents', 1), target: 'documents' },
    { id: 'belongings', done: done('belongings', 1), target: 'belongings' },
    { id: 'accounts', done: done('accounts', 3), target: 'accounts' },
    { id: 'devices', done: done('devices', 1), target: 'devices' },
    { id: 'bills', done: done('bills', 1), target: 'bills' },
    { id: 'wishes', done: done('wishes', 1), target: 'wishes' },
    { id: 'export', done: vault.lastExportedAt !== null, target: 'export' },
    { id: 'review', done: review !== null && review < REVIEW_INTERVAL_DAYS, target: 'review' },
  ];

  const percent = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  return { percent, checks };
}
