import { generateKeyPairSync } from 'node:crypto';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Installer, type AutoUpdaterLike } from '../src/main/installer';
import { NoticeNotFound, Updater } from '../src/main/updater';
import { installBlockReason, type InstallState, type UpdateStatus } from '../src/shared/update';

type Handlers = { progress: Array<(p: { percent: number }) => void>; done: Array<(i: { version: string; downloadedFile?: string }) => void>; error: Array<(e: Error) => void> };

function fakeUpdater(offered: string | null, opts: { failDownload?: boolean; file?: string } = {}) {
  const h: Handlers = { progress: [], done: [], error: [] };
  let quit = 0;
  const feeds: string[] = [];
  const u = {
    autoDownload: true,
    autoInstallOnAppQuit: false,
    allowDowngrade: true,
    allowPrerelease: true,
    checkForUpdates: async () => (offered ? { updateInfo: { version: offered } } : null),
    downloadUpdate: async () => {
      if (opts.failDownload) throw new Error('sha512 checksum mismatch');
      h.progress.forEach((f) => f({ percent: 40.4 }));
      h.done.forEach((f) => f({ version: offered ?? '', downloadedFile: opts.file }));
    },
    quitAndInstall: () => {
      quit++;
    },
    setFeedURL: (o: { url: string }) => {
      feeds.push(o.url);
    },
    on(event: string, cb: never) {
      if (event === 'download-progress') h.progress.push(cb);
      else if (event === 'update-downloaded') h.done.push(cb);
      else h.error.push(cb);
    },
  } as AutoUpdaterLike;
  return { u, quits: () => quit, feeds };
}

const announced = (latest: string | null, level: UpdateStatus['level'] = 'available'): UpdateStatus =>
  ({ configured: true, currentVersion: '1.0.0', level, lastCheckedAt: null, lastError: null, latestVersion: latest, title: null, notes: [], publishedAt: null, showNotice: true, promptDue: false, enforceAt: null, daysUntilEnforce: null, downloadUrl: null, feedUrl: null, installerHashes: [] });

describe('installing from inside the app', () => {
  it('only installs the version the signed notice announced', () => {
    expect(installBlockReason({ level: 'available', latestVersion: '1.1.0' }, '1.1.0')).toBeNull();
    expect(installBlockReason({ level: 'available', latestVersion: '1.1.0' }, '9.9.9')).toMatch(/not ready/);
    expect(installBlockReason({ level: 'none', latestVersion: '1.1.0' }, '1.1.0')).toMatch(/No update/);
    expect(installBlockReason({ level: 'available', latestVersion: null }, '1.1.0')).toMatch(/No update/);
    expect(installBlockReason({ level: 'available', latestVersion: '1.1.0' }, 'evil')).toMatch(/not valid/);
  });

  it('downloads, reports progress, then restarts on request, and sets safe defaults', async () => {
    const f = fakeUpdater('1.1.0');
    const states: InstallState[] = [];
    const inst = new Installer({ updater: f.u, supported: true, status: () => announced('1.1.0'), onChange: (s) => states.push(s) });
    expect(f.u.autoDownload).toBe(false);
    expect(f.u.allowDowngrade).toBe(false);
    expect(f.u.allowPrerelease).toBe(false);
    expect(inst.restart().ok).toBe(false); // nothing downloaded yet
    expect((await inst.start()).ok).toBe(true);
    expect(inst.get().phase).toBe('ready');
    expect(states.some((s) => s.phase === 'downloading' && s.percent === 40)).toBe(true);
    expect(inst.restart().ok).toBe(true);
    expect(f.quits()).toBe(1);
  });

  it('refuses when GitHub offers a different version than the signed notice', async () => {
    const f = fakeUpdater('2.0.0');
    const inst = new Installer({ updater: f.u, supported: true, status: () => announced('1.1.0'), onChange: () => undefined });
    const r = await inst.start();
    expect(r.ok).toBe(false);
    expect(inst.get().phase).toBe('error');
    expect(inst.restart().ok).toBe(false);
  });

  it('refuses without a signed announcement, and on builds that cannot update themselves', async () => {
    const none = new Installer({ updater: fakeUpdater('1.1.0').u, supported: true, status: () => announced(null, 'none'), onChange: () => undefined });
    expect((await none.start()).ok).toBe(false);
    const unsupported = new Installer({ updater: fakeUpdater('1.1.0').u, supported: false, status: () => announced('1.1.0'), onChange: () => undefined });
    const r = await unsupported.start();
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/download button/);
  });

  it('reports a failed download (for example a wrong checksum) and can try again', async () => {
    const f = fakeUpdater('1.1.0', { failDownload: true });
    const inst = new Installer({ updater: f.u, supported: true, status: () => announced('1.1.0'), onChange: () => undefined });
    const r = await inst.start();
    expect(r.ok).toBe(false);
    expect(inst.get().error).toMatch(/checksum/);
    expect(inst.get().phase).toBe('error');
    const again = await inst.start(); // allowed to retry
    expect(again.ok).toBe(false);
  });
});

describe('a notice that has not been published yet', () => {
  it('is not shown as an error', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-upd-'));
    const { publicKey } = generateKeyPairSync('ed25519');
    const u = new Updater({
      dir,
      version: '1.0.0',
      urls: ['https://github.com/someone/app/releases/latest/download/update.json'],
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      fetchText: async () => {
        throw new NoticeNotFound('none yet');
      },
    });
    const s = await u.check();
    expect(s.lastError).toBeNull();
    expect(s.level).toBe('none');
    expect(s.lastCheckedAt).not.toBeNull();
  });

  it('a real network failure is still reported', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-upd-'));
    const { publicKey } = generateKeyPairSync('ed25519');
    const u = new Updater({
      dir,
      version: '1.0.0',
      urls: ['https://github.com/someone/app/releases/latest/download/update.json'],
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      fetchText: async () => {
        throw new Error('Update server answered 500.');
      },
    });
    expect((await u.check()).lastError).toMatch(/500/);
  });
});

describe('the signed notice protects the download itself', () => {
  const sha = (b: Buffer) => createHash('sha512').update(b).digest('base64');

  async function setup(content: string, hashes: (good: string) => Array<{ name: string; sha512: string }>) {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-dl-'));
    const file = join(dir, 'Ariadne-Setup-1.1.0.exe');
    await writeFile(file, content);
    const f = fakeUpdater('1.1.0', { file });
    const status = { ...announced('1.1.0'), feedUrl: 'https://updates.mysite.com/ariadne/', installerHashes: hashes(sha(Buffer.from('REAL INSTALLER'))) };
    const inst = new Installer({ updater: f.u, supported: true, status: () => status, onChange: () => undefined });
    return { inst, f, file };
  }

  it('installs a file whose hash matches the signed notice, from the server the notice names', async () => {
    const { inst, f } = await setup('REAL INSTALLER', (good) => [{ name: 'Ariadne-Setup-1.1.0.exe', sha512: good }]);
    expect((await inst.start()).ok).toBe(true);
    expect(inst.get().phase).toBe('ready');
    expect(f.feeds).toEqual(['https://updates.mysite.com/ariadne/']);
    expect(f.u.autoInstallOnAppQuit).toBe(false);
  });

  it('deletes and refuses a file that was swapped on the server', async () => {
    const { inst, file } = await setup('EVIL INSTALLER', (good) => [{ name: 'Ariadne-Setup-1.1.0.exe', sha512: good }]);
    const r = await inst.start();
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/does not match the signed notice/);
    expect(inst.get().phase).toBe('error');
    expect(inst.restart().ok).toBe(false);
    await expect(stat(file)).rejects.toThrow(); // removed
  });

  it('refuses a file that the notice does not list at all', async () => {
    const { inst } = await setup('REAL INSTALLER', (good) => [{ name: 'Something-Else.exe', sha512: good }]);
    expect((await inst.start()).ok).toBe(false);
  });

  it('a notice without hashes still works (older notices)', async () => {
    const { inst } = await setup('anything', () => []);
    expect((await inst.start()).ok).toBe(true);
  });
});
