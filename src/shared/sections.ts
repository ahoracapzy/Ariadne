import { slug, type T } from './i18n';
import type { Entry, SectionId, Vault } from './schema';
import { newId } from './schema';

export type FieldType = 'text' | 'textarea' | 'select' | 'tel' | 'email' | 'date';

export interface FieldDef {
  key: string;
  type: FieldType;
  /** Canonical English values stored in the file; shown translated. */
  options?: string[];
  /** Canonical English suggestions; shown (and inserted) translated. */
  suggestions?: string[];
  /** Shown in the short "guide mode" form. */
  quick?: boolean;
  required?: boolean;
}

export interface SectionDef {
  id: SectionId;
  titleKey: string;
  subtitleKeys: string[];
  fields: FieldDef[];
}

export const SECTIONS: Record<SectionId, SectionDef> = {
  contacts: {
    id: 'contacts',
    titleKey: 'name',
    subtitleKeys: ['relationship', 'phone'],
    fields: [
      { key: 'name', type: 'text', quick: true, required: true },
      {
        key: 'relationship',
        type: 'select',
        options: ['Family', 'Partner', 'Friend', 'Lawyer', 'Accountant', 'Doctor', 'Employer or business partner', 'Neighbour', 'Other'],
        quick: true,
      },
      { key: 'phone', type: 'tel', quick: true },
      { key: 'email', type: 'email' },
      { key: 'priority', type: 'select', options: ['Call first', 'Call next', 'Call if needed'] },
      { key: 'why', type: 'textarea' },
    ],
  },
  documents: {
    id: 'documents',
    titleKey: 'document',
    subtitleKeys: ['location'],
    fields: [
      {
        key: 'document',
        type: 'text',
        quick: true,
        required: true,
        suggestions: ['Passport', 'National ID card', 'Birth certificate', 'Marriage certificate', 'Property deed', 'Vehicle papers', 'Insurance policy', 'Tax records', 'Existing will', 'Medical records', 'Employment contract', 'Residence permit or visa'],
      },
      { key: 'location', type: 'text', quick: true },
      { key: 'expires', type: 'date' },
      { key: 'copies', type: 'text' },
      { key: 'notes', type: 'textarea' },
    ],
  },
  belongings: {
    id: 'belongings',
    titleKey: 'item',
    subtitleKeys: ['location'],
    fields: [
      {
        key: 'item',
        type: 'text',
        quick: true,
        required: true,
        suggestions: ['Spare keys', 'Home safe', 'Safe-deposit box', 'Cash reserve', 'Jewellery', 'Car keys', 'Hardware wallet', 'Backup drive', 'Family photos', 'Tools and equipment'],
      },
      { key: 'location', type: 'text', quick: true },
      { key: 'access', type: 'text' },
      { key: 'notes', type: 'textarea' },
    ],
  },
  accounts: {
    id: 'accounts',
    titleKey: 'name',
    subtitleKeys: ['category', 'access'],
    fields: [
      {
        key: 'category',
        type: 'select',
        options: ['Bank account', 'Savings or investments', 'Pension', 'Insurance', 'Crypto wallet', 'Crypto exchange', 'Email', 'Social media', 'Cloud storage', 'Domain or website', 'Business or freelance', 'Loan or debt', 'Other'],
        quick: true,
      },
      { key: 'name', type: 'text', quick: true, required: true },
      {
        key: 'access',
        type: 'text',
        quick: true,
      },
      {
        key: 'afterwards',
        type: 'select',
        options: ['Keep open for now', 'Save the data first', 'Memorialise it', 'Close it', 'Ask someone to decide'],
      },
      { key: 'twofactor', type: 'text' },
      { key: 'renews', type: 'date' },
      { key: 'purpose', type: 'text' },
      { key: 'helper', type: 'text' },
      { key: 'notes', type: 'textarea' },
    ],
  },
  devices: {
    id: 'devices',
    titleKey: 'device',
    subtitleKeys: ['unlock'],
    fields: [
      {
        key: 'device',
        type: 'text',
        quick: true,
        required: true,
        suggestions: ['Phone', 'Laptop', 'Desktop computer', 'Tablet', 'Home router', 'Smart watch', 'Hardware security key', 'Password manager'],
      },
      { key: 'unlock', type: 'text', quick: true },
      { key: 'twofactor', type: 'text' },
      { key: 'notes', type: 'textarea' },
    ],
  },
  bills: {
    id: 'bills',
    titleKey: 'name',
    subtitleKeys: ['action', 'frequency'],
    fields: [
      { key: 'name', type: 'text', quick: true, required: true },
      { key: 'action', type: 'select', options: ['Keep paying', 'Cancel it', 'Ask someone to decide', 'Transfer it'], quick: true },
      { key: 'frequency', type: 'select', options: ['Monthly', 'Quarterly', 'Yearly', 'One-off'], quick: true },
      { key: 'due', type: 'date' },
      { key: 'paidFrom', type: 'text' },
      { key: 'notes', type: 'textarea' },
    ],
  },
  wishes: {
    id: 'wishes',
    titleKey: 'topic',
    subtitleKeys: [],
    fields: [
      {
        key: 'topic',
        type: 'text',
        quick: true,
        required: true,
        suggestions: ['Children or dependants', 'Pets', 'Funeral or memorial', 'Messages to loved ones', 'Medical wishes', 'Home and belongings', 'Digital life and social media', 'Other'],
      },
      { key: 'details', type: 'textarea', quick: true },
    ],
  },
};

export const SECTION_LIST: SectionDef[] = Object.values(SECTIONS);

/** Label of a field: the section-specific text, else the shared one. */
export function fieldLabel(t: T, section: SectionId, key: string): string {
  return t.has(`f.${section}.${key}`) ? t(`f.${section}.${key}`) : t(`f.${key}`);
}
export function fieldPlaceholder(t: T, section: SectionId, key: string): string | undefined {
  const k = t.has(`f.${section}.${key}.p`) ? `f.${section}.${key}.p` : t.has(`f.${key}.p`) ? `f.${key}.p` : null;
  return k ? t(k) : undefined;
}
export function fieldHint(t: T, section: SectionId, key: string): string | undefined {
  return t.has(`f.${section}.${key}.h`) ? t(`f.${section}.${key}.h`) : undefined;
}
/** Canonical English option value -> translated label. */
export function optionLabel(t: T, value: string): string {
  const k = `o.${slug(value)}`;
  return t.has(k) ? t(k) : value;
}
/** Canonical English suggestion -> translated text (what gets inserted). */
export function suggestionText(t: T, value: string): string {
  const k = `g.${slug(value)}`;
  return t.has(k) ? t(k) : value;
}

export function entryTitle(t: T, def: SectionDef, entry: Entry): string {
  return (entry.values[def.titleKey] ?? '').trim() || t('c.untitled');
}

export function entrySubtitle(t: T, def: SectionDef, entry: Entry): string {
  const field = (k: string) => def.fields.find((f) => f.key === k);
  return def.subtitleKeys
    .map((k) => {
      const v = (entry.values[k] ?? '').trim();
      return field(k)?.type === 'select' ? optionLabel(t, v) : v;
    })
    .filter(Boolean)
    .join(' - ');
}

// ---------------------------------------------------------------- templates

export interface Template {
  id: string;
  entries: Partial<Record<SectionId, Array<Record<string, string>>>>;
}

export const TEMPLATES: Template[] = [
  { id: 'blank', entries: {} },
  {
    id: 'single',
    entries: {
      contacts: [{ name: '', relationship: 'Family', priority: 'Call first' }],
      documents: [{ document: 'Passport' }, { document: 'Insurance policy' }],
      belongings: [{ item: 'Spare keys' }],
      accounts: [{ category: 'Bank account', name: '' }, { category: 'Email', name: '' }],
      devices: [{ device: 'Phone' }, { device: 'Laptop' }],
      bills: [{ name: 'Rent or mortgage', action: 'Keep paying', frequency: 'Monthly' }],
    },
  },
  {
    id: 'family',
    entries: {
      contacts: [{ name: '', relationship: 'Partner', priority: 'Call first' }, { name: '', relationship: 'Lawyer', priority: 'Call next' }],
      documents: [{ document: 'Marriage certificate' }, { document: 'Birth certificate' }, { document: 'Insurance policy' }, { document: 'Property deed' }],
      belongings: [{ item: 'Home safe' }, { item: 'Spare keys' }],
      accounts: [{ category: 'Bank account', name: '' }, { category: 'Insurance', name: '' }, { category: 'Email', name: '' }],
      devices: [{ device: 'Phone' }, { device: 'Laptop' }],
      bills: [{ name: 'Rent or mortgage', action: 'Keep paying', frequency: 'Monthly' }, { name: 'School fees', action: 'Keep paying', frequency: 'Quarterly' }],
      wishes: [{ topic: 'Children or dependants' }],
    },
  },
  {
    id: 'freelancer',
    entries: {
      contacts: [{ name: '', relationship: 'Accountant', priority: 'Call next' }, { name: '', relationship: 'Employer or business partner', priority: 'Call next' }],
      documents: [{ document: 'Tax records' }, { document: 'Employment contract' }],
      accounts: [{ category: 'Business or freelance', name: '' }, { category: 'Domain or website', name: '' }, { category: 'Cloud storage', name: '' }, { category: 'Bank account', name: '' }],
      devices: [{ device: 'Laptop' }, { device: 'Password manager' }],
      bills: [{ name: 'Software subscriptions', action: 'Ask someone to decide', frequency: 'Monthly' }, { name: 'Hosting and domains', action: 'Ask someone to decide', frequency: 'Yearly' }],
      wishes: [{ topic: 'Digital life and social media' }],
    },
  },
  {
    id: 'traveller',
    entries: {
      contacts: [{ name: '', relationship: 'Family', priority: 'Call first' }, { name: '', relationship: 'Friend', priority: 'Call next' }],
      documents: [{ document: 'Passport' }, { document: 'Residence permit or visa' }, { document: 'Insurance policy' }],
      belongings: [{ item: 'Spare keys' }, { item: 'Cash reserve' }],
      accounts: [{ category: 'Bank account', name: '' }, { category: 'Email', name: '' }, { category: 'Insurance', name: '' }],
      devices: [{ device: 'Phone' }, { device: 'Laptop' }],
      wishes: [{ topic: 'Medical wishes' }],
    },
  },
  {
    id: 'crypto',
    entries: {
      contacts: [{ name: '', relationship: 'Family', priority: 'Call first' }],
      belongings: [{ item: 'Hardware wallet' }, { item: 'Backup drive' }, { item: 'Safe-deposit box' }],
      accounts: [
        { category: 'Crypto wallet', name: '', notes: 'Say where the device and the paper backup are kept, in separate places.' },
        { category: 'Crypto exchange', name: '' },
        { category: 'Email', name: '' },
      ],
      devices: [{ device: 'Phone' }, { device: 'Hardware security key' }, { device: 'Password manager' }],
      wishes: [{ topic: 'Digital life and social media' }],
    },
  },
];

/** Adds empty prompts for a starting point. Free-text values are written in the chosen language. */
export function applyTemplate(vault: Vault, templateId: string, t: T, now = new Date()): Vault {
  const tpl = TEMPLATES.find((x) => x.id === templateId);
  if (!tpl) return vault;
  const iso = now.toISOString();
  const sections = { ...vault.sections };
  for (const [id, rows] of Object.entries(tpl.entries) as Array<[SectionId, Array<Record<string, string>>]>) {
    const def = SECTIONS[id];
    const localized = rows.map((values) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(values)) {
        const type = def.fields.find((f) => f.key === k)?.type;
        out[k] = type === 'select' ? v : k === 'notes' && v.startsWith('Say where the device') ? t('g.crypto_note') : suggestionText(t, v);
      }
      return { id: newId(), values: out, updatedAt: iso };
    });
    sections[id] = [...sections[id], ...localized];
  }
  return { ...vault, sections, updatedAt: iso };
}

const PRIORITY_ORDER: Record<string, number> = { 'Call first': 0, 'Call next': 1, 'Call if needed': 2 };

/** People are shown (and printed) most urgent first; everything else keeps the order it was written in. */
export function sortedEntries(id: SectionId, entries: Entry[]): Entry[] {
  if (id !== 'contacts') return entries;
  return [...entries].sort((a, b) => (PRIORITY_ORDER[a.values.priority ?? ''] ?? 3) - (PRIORITY_ORDER[b.values.priority ?? ''] ?? 3));
}
