import { z } from 'zod';

export const SECTION_IDS = ['contacts', 'documents', 'belongings', 'accounts', 'devices', 'bills', 'wishes'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const entrySchema = z.object({
  id: z.string().min(1).max(64),
  values: z.record(z.string().max(60), z.string().max(5000)),
  updatedAt: z.string().max(40),
});
export type Entry = z.infer<typeof entrySchema>;

const list = z.array(entrySchema).max(500);

export const settingsSchema = z.object({
  autoLockMinutes: z.number().int().min(0).max(240),
  theme: z.enum(['system', 'light', 'dark']),
  paperSize: z.enum(['A4', 'Letter']),
});
export type Settings = z.infer<typeof settingsSchema>;

export const vaultSchema = z.object({
  schema: z.literal(1),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
  reviewedAt: z.string().max(40).nullable(),
  lastExportedAt: z.string().max(40).nullable(),
  ownerName: z.string().max(120),
  settings: settingsSchema,
  /** How the family gets into the digital copy: where it is kept, who holds the passphrase, who can help. */
  access: z.object({ where: z.string().max(160), keeper: z.string().max(160), helper: z.string().max(160) }).optional(),
  /** Which platform legacy tools (Apple, Google, ...) are set up, and who was chosen. */
  legacy: z.record(z.string().max(30), z.object({ done: z.boolean(), who: z.string().max(120).optional(), where: z.string().max(300).optional() })).optional(),
  /** Remembers that family key cards were made, so the app can say when they stop matching. */
  familyKeys: z.object({ createdAt: z.string().max(40), needed: z.number().int().min(2).max(10), total: z.number().int().min(2).max(10) }).optional(),
  sections: z.object({
    contacts: list,
    documents: list,
    belongings: list,
    accounts: list,
    devices: list,
    bills: list,
    wishes: list,
  }),
});
export type Vault = z.infer<typeof vaultSchema>;

export function newId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

export function emptyVault(ownerName = '', now = new Date()): Vault {
  const iso = now.toISOString();
  return {
    schema: 1,
    createdAt: iso,
    updatedAt: iso,
    reviewedAt: iso,
    lastExportedAt: null,
    ownerName,
    settings: { autoLockMinutes: 5, theme: 'system', paperSize: 'A4' },
    sections: { contacts: [], documents: [], belongings: [], accounts: [], devices: [], bills: [], wishes: [] },
  };
}

/** On-disk container. `vault` is present when unencrypted, the cipher fields when encrypted. */
export const FILE_FORMAT = 'ariadne-vault';
/** Files written before the app was renamed. They are still opened, and saved in the new format. */
export const LEGACY_FILE_FORMATS = ['zimo-handover-vault'] as const;
export const ACCEPTED_FILE_FORMATS = [FILE_FORMAT, ...LEGACY_FILE_FORMATS] as [typeof FILE_FORMAT, ...typeof LEGACY_FILE_FORMATS];
