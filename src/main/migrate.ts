import { copyFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const exists = (p: string) => stat(p).then(() => true, () => false);

/**
 * The app used to live in a differently named folder. If this folder has no guide yet but an old one does,
 * copy the old files over once. The old folder is left untouched, so nothing can be lost.
 * Returns the folder that was copied from, or null.
 */
export async function migrateLegacyData(dir: string, legacyDirs: string[]): Promise<string | null> {
  if (await exists(join(dir, 'vault.json'))) return null;
  for (const old of legacyDirs) {
    if (!(await exists(join(old, 'vault.json')))) continue;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    for (const name of ['vault.json', 'prefs.json']) {
      if (await exists(join(old, name))) await copyFile(join(old, name), join(dir, name));
    }
    return old;
  }
  return null;
}
