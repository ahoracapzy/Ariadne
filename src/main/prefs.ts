import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { LANG_CODES } from '../shared/i18n';

export const prefsSchema = z.object({
  language: z.enum(LANG_CODES).optional(),
  sidebarCollapsed: z.boolean().optional(),
  /** Folder that receives an automatic copy of the guide after every change. */
  backupDir: z.string().max(1000).optional(),
  bounds: z.object({ x: z.number().int(), y: z.number().int(), width: z.number().int().min(400).max(10000), height: z.number().int().min(300).max(10000) }).optional(),
});
export type Prefs = z.infer<typeof prefsSchema>;

/** Small, non-sensitive preferences kept outside the vault so they apply before it is unlocked. */
export class PrefsStore {
  private data: Prefs = {};
  constructor(private readonly dir: string) {}
  private get file(): string {
    return join(this.dir, 'prefs.json');
  }
  async load(): Promise<void> {
    try {
      const parsed = prefsSchema.safeParse(JSON.parse(await readFile(this.file, 'utf8')));
      this.data = parsed.success ? parsed.data : {};
    } catch {
      this.data = {};
    }
  }
  get(): Prefs {
    return { ...this.data };
  }
  async set(patch: unknown): Promise<Prefs> {
    const merged = prefsSchema.safeParse({ ...this.data, ...(patch as object) });
    if (!merged.success) return this.get();
    this.data = merged.data;
    await mkdir(this.dir, { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(this.data), 'utf8');
    await rename(tmp, this.file);
    return this.get();
  }
}
