import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename } from 'node:path';
import { blankInstallState, installBlockReason, type InstallPhase, type InstallState, type UpdateStatus } from '../shared/update';

/** The small part of electron-updater that the app uses. A stand-in is used in tests. */
export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  allowPrerelease: boolean;
  checkForUpdates(): Promise<{ updateInfo: { version: string } } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
  on(event: 'download-progress', cb: (p: { percent: number }) => void): unknown;
  on(event: 'update-downloaded', cb: (i: { version: string; downloadedFile?: string }) => void): unknown;
  /** Optional: lets a signed notice point the updater at your own server. */
  setFeedURL?(options: { provider: 'generic'; url: string }): void;
  on(event: 'error', cb: (e: Error) => void): unknown;
}

export interface InstallerOptions {
  updater: AutoUpdaterLike;
  /** False when this build cannot replace itself (development run, portable build, unsupported system). */
  supported: boolean;
  /** The latest signed notice. Nothing is installed unless it announced that very version. */
  status: () => UpdateStatus;
  onChange: (s: InstallState) => void;
  /** Why this copy cannot update itself, when it cannot. Shown after the plain message. */
  unsupportedReason?: string;
  /** SHA-512 (base64) of a file. Replaced in tests. */
  hashFile?: (path: string) => Promise<string>;
  /** Deletes a file that failed verification. Replaced in tests. */
  removeFile?: (path: string) => Promise<void>;
}

export function sha512OfFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash('sha512');
    createReadStream(path).on('data', (c) => h.update(c)).on('end', () => resolve(h.digest('base64'))).on('error', reject);
  });
}

/**
 * Downloads and installs a new version from inside the app. It only ever acts on a version that the owner's
 * signed notice announced, and electron-updater checks the file's hash before anything is installed.
 */
export class Installer {
  private state: InstallState;
  private downloadedFile: string | undefined;

  constructor(private readonly o: InstallerOptions) {
    this.state = blankInstallState(o.supported);
    const u = o.updater;
    u.autoDownload = false; // nothing is downloaded until the person clicks
    u.autoInstallOnAppQuit = false; // only the verified "Restart" button installs; nothing is applied silently
    u.allowDowngrade = false;
    u.allowPrerelease = false;
    u.on('download-progress', (p) => this.set({ phase: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent))) }));
    u.on('update-downloaded', (i) => {
      this.downloadedFile = i.downloadedFile;
      this.set({ version: i.version });
    });
    u.on('error', (e) => {
      if (this.state.phase === 'checking' || this.state.phase === 'downloading') this.set({ phase: 'error', error: ((e.message || 'The update failed.').split('\n')[0] ?? '').slice(0, 200) });
    });
  }

  private phase(): InstallPhase {
    return this.state.phase;
  }

  get(): InstallState {
    return { ...this.state };
  }

  private set(patch: Partial<InstallState>): void {
    this.state = { ...this.state, ...patch };
    this.o.onChange(this.get());
  }

  async start(): Promise<{ ok: boolean; error?: string }> {
    if (!this.state.supported) return { ok: false, error: `This copy of the app cannot update itself. Use the download button instead.${this.o.unsupportedReason ? ` (${this.o.unsupportedReason})` : ''}` };
    if (this.state.phase === 'checking' || this.state.phase === 'downloading') return { ok: true };
    if (this.state.phase === 'ready') return { ok: true };
    const status = this.o.status();
    if (status.level === 'none' || !status.latestVersion) return this.fail(installBlockReason(status, status.latestVersion ?? '') ?? 'No update has been announced.');
    this.set({ phase: 'checking', percent: 0, version: status.latestVersion, error: null });
    this.downloadedFile = undefined;
    try {
      if (status.feedUrl) this.o.updater.setFeedURL?.({ provider: 'generic', url: status.feedUrl });
      const found = await this.o.updater.checkForUpdates();
      const offered = found?.updateInfo.version ?? '';
      const reason = installBlockReason(status, offered);
      if (reason) return this.fail(reason);
      this.set({ phase: 'downloading', percent: 0 });
      await this.o.updater.downloadUpdate();
      const bad = await this.verifyDownload(status.installerHashes);
      if (bad) return this.fail(bad);
      this.set({ phase: 'ready', percent: 100, error: null });
      return { ok: true };
    } catch (e) {
      return this.fail((e as Error).message || 'The update failed.');
    }
  }

  /** Compares the downloaded installer with the hash in the signed notice. Returns a reason when it must not be used. */
  private async verifyDownload(hashes: Array<{ name: string; sha512: string }>): Promise<string | null> {
    if (hashes.length === 0) return null; // an older notice without hashes: the downloader's own checksum still applies
    this.set({ phase: 'verifying' });
    const file = this.downloadedFile;
    const want = file ? hashes.find((h) => h.name === basename(file)) : undefined;
    const got = file && want ? await (this.o.hashFile ?? sha512OfFile)(file).catch(() => '') : '';
    if (want && got && got === want.sha512) return null;
    if (file) await (this.o.removeFile ?? ((f: string) => rm(f, { force: true })))(file).catch(() => undefined);
    return 'The downloaded file does not match the signed notice, so it was not installed.';
  }

  restart(): { ok: boolean; error?: string } {
    if (this.state.phase !== 'ready') return { ok: false, error: 'There is no downloaded update yet.' };
    this.o.updater.quitAndInstall(true, true); // silent: no installer wizard, then the app starts again by itself
    return { ok: true };
  }

  private fail(raw: string): { ok: false; error: string } {
    const error = (raw.split('\n')[0] ?? raw).slice(0, 200) || 'The update failed.';
    this.set({ phase: 'error', error });
    return { ok: false, error };
  }
}

/** A pretend updater for tests and screenshots of the interface. Never used by a packaged app. */
export function createDemoUpdater(version: string): AutoUpdaterLike {
  const handlers: { progress: Array<(p: { percent: number }) => void>; done: Array<(i: { version: string; downloadedFile?: string }) => void>; error: Array<(e: Error) => void> } = { progress: [], done: [], error: [] };
  return {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    allowDowngrade: false,
    allowPrerelease: false,
    checkForUpdates: async () => ({ updateInfo: { version } }),
    downloadUpdate: async () => {
      for (const pct of [20, 55, 90, 100]) {
        await new Promise((r) => setTimeout(r, 250));
        handlers.progress.forEach((h) => h({ percent: pct }));
      }
      handlers.done.forEach((h) => h({ version, downloadedFile: process.env.ARIADNE_DEMO_UPDATE_FILE }));
    },
    quitAndInstall: () => undefined,
    on(event: string, cb: never) {
      if (event === 'download-progress') handlers.progress.push(cb);
      else if (event === 'update-downloaded') handlers.done.push(cb);
      else handlers.error.push(cb);
    },
  } as AutoUpdaterLike;
}

/** A stand-in for builds that cannot replace themselves: it does nothing and the Installer reports "unsupported". */
export const inertUpdater: AutoUpdaterLike = {
  autoDownload: false,
  autoInstallOnAppQuit: false,
  allowDowngrade: false,
  allowPrerelease: false,
  checkForUpdates: async () => null,
  downloadUpdate: async () => undefined,
  quitAndInstall: () => undefined,
  on: () => undefined,
} as AutoUpdaterLike;
