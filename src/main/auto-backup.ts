import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

export interface BackupStatus {
  dir: string | null;
  lastAt: string | null;
  lastError: string | null;
}

const LATEST = 'Ariadne backup.ariadne';
const DATED = /^Ariadne backup \d{4}-\d{2}-\d{2}\.ariadne$/;
export const KEEP_DAYS = 7;

/**
 * Keeps a fresh copy of the guide in a folder the person chose (a USB stick, or a folder that a cloud service
 * syncs). Copies are the same file the app keeps, so they are encrypted exactly when the guide is.
 */
export class AutoBackup {
  private timer: NodeJS.Timeout | undefined;
  private lastError: string | null = null;

  constructor(
    private readonly getDir: () => string | undefined,
    /** Writes the current guide to a path. */
    private readonly write: (target: string) => Promise<{ ok: boolean; error?: string }>,
    private readonly debounceMs = 3000,
    private readonly today: () => string = () => new Date().toISOString().slice(0, 10),
  ) {}

  /** Call after every successful save. The copy is made a few seconds after the last change. */
  schedule(): void {
    if (!this.getDir()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.copyNow(), this.debounceMs);
    this.timer.unref?.();
  }

  async status(): Promise<BackupStatus> {
    const dir = this.getDir() ?? null;
    let lastAt: string | null = null;
    if (dir) {
      try {
        lastAt = (await stat(join(dir, LATEST))).mtime.toISOString();
      } catch {
        lastAt = null;
      }
    }
    return { dir, lastAt, lastError: this.lastError };
  }

  async copyNow(): Promise<{ ok: boolean; error?: string }> {
    clearTimeout(this.timer);
    const dir = this.getDir();
    if (!dir) return { ok: false, error: 'No folder chosen.' };
    if (!isAbsolute(dir)) return this.fail('The folder is not valid.');
    try {
      await mkdir(dir, { recursive: true });
      const latest = join(dir, LATEST);
      const r = await this.write(`${latest}.tmp`);
      if (!r.ok) return this.fail(r.error ?? 'Could not write the copy.');
      await rename(`${latest}.tmp`, latest);
      // One dated copy per day, so a mistake made today can still be undone from yesterday's copy.
      const dated = join(dir, `Ariadne backup ${this.today()}.ariadne`);
      if (!(await stat(dated).then(() => true, () => false))) {
        const d = await this.write(`${dated}.tmp`);
        if (d.ok) await rename(`${dated}.tmp`, dated);
      }
      const old = (await readdir(dir)).filter((f) => DATED.test(f)).sort().reverse().slice(KEEP_DAYS);
      for (const f of old) await rm(join(dir, f), { force: true });
      this.lastError = null;
      return { ok: true };
    } catch (e) {
      return this.fail((e as Error).message);
    }
  }

  private fail(error: string): { ok: false; error: string } {
    this.lastError = error;
    return { ok: false, error };
  }
}

/** A folder is usable when it exists (or can be made) and a file can be written into it. */
export async function checkWritableDir(dir: string): Promise<string | null> {
  if (!isAbsolute(dir)) return 'The folder is not valid.';
  try {
    await mkdir(dir, { recursive: true });
    const probe = join(dir, '.ariadne-write-test');
    await writeFile(probe, 'x');
    await rm(probe, { force: true });
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
