import { app, BrowserWindow, dialog, ipcMain, Menu, screen, session, shell, type IpcMainInvokeEvent } from 'electron';
import { existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { ExportOptions } from '../shared/api';
import { APP_ID, APP_NAME, UPDATE_CHECK_INTERVAL_MS, UPDATE_FETCH_TIMEOUT_MS, UPDATE_MAX_BYTES, UPDATE_PUBLIC_KEY_PEM, UPDATE_URLS } from '../shared/config';
import { blankInstallState, isSafeDownloadUrl, type InstallState } from '../shared/update';
import { createT, matchLocale } from '../shared/i18n';
import { buildDatesCalendar, buildReviewCalendar } from './ics';
import { datedItems } from '../shared/dates';
import { SECTIONS, entryTitle, fieldLabel } from '../shared/sections';
import { AutoBackup, checkWritableDir } from './auto-backup';
import { buildKeyCardsHtml } from './keycards-html';
import { migrateLegacyData } from './migrate';
import { CardsError, makeCards, passphraseFromCodes } from './shamir';
import { PrefsStore } from './prefs';
import { buildGuideHtml } from './pdf-html';
import { htmlToPdf } from './pdf';
import { createDemoUpdater, inertUpdater, Installer, type AutoUpdaterLike } from './installer';
import { NoticeNotFound, Updater } from './updater';
import { VaultStore } from './vault-store';

// A packaged app refuses to be started with a debugging port: anyone who could do that could read an unlocked guide.
if (app.isPackaged && process.argv.some((a) => /^--(remote-debugging|inspect)/.test(a))) app.exit(1);

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Tests may redirect the data folder; a packaged app never honours this.
const dataDir = !app.isPackaged && process.env.ARIADNE_DATA_DIR ? resolve(process.env.ARIADNE_DATA_DIR) : app.getPath('userData');
if (dataDir !== app.getPath('userData')) app.setPath('userData', dataDir);

const indexHtml = join(__dirname, '../renderer/index.html');
let mainWindow: BrowserWindow | null = null;
const store = new VaultStore(dataDir);
const prefs = new PrefsStore(dataDir);
const currentT = () => createT(prefs.get().language ?? matchLocale(app.getLocale()));

const autoBackup = new AutoBackup(() => prefs.get().backupDir, (target) => store.exportBackup(target));

const updateSession = () => session.fromPartition('ariadne-updates');

/** HTTPS only, no cookies, short timeout and a hard size limit. */
async function fetchText(url: string): Promise<string> {
  if (!url.startsWith('https://')) throw new Error('Update URL must use HTTPS.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), UPDATE_FETCH_TIMEOUT_MS);
  try {
    const res = await updateSession().fetch(url, { signal: ctl.signal, credentials: 'omit', headers: { 'User-Agent': `Ariadne/${app.getVersion()}`, Accept: 'application/json' } });
    if (res.status === 404) throw new NoticeNotFound('No update notice has been published yet.');
    if (!res.ok) throw new Error(`Update server answered ${res.status}.`);
    if (res.url && !res.url.startsWith('https://')) throw new Error('Update server redirected to a non-HTTPS address.');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > UPDATE_MAX_BYTES) throw new Error('Update notice is too large.');
    return buf.toString('utf8');
  } finally {
    clearTimeout(timer);
  }
}

// Test seam for screenshots and demos only. A packaged app always uses the built-in public key.
const testKey = !app.isPackaged && process.env.ARIADNE_TEST_UPDATE_KEY ? readFileSync(process.env.ARIADNE_TEST_UPDATE_KEY, 'utf8') : null;
const updater = new Updater({ dir: dataDir, version: app.getVersion(), urls: UPDATE_URLS, publicKeyPem: testKey ?? UPDATE_PUBLIC_KEY_PEM, fetchText });

/** Asks where to save a file. Automatic tests (never a packaged app) can name the path through an environment variable. */
async function askSavePath(options: Electron.SaveDialogOptions, testVar: string): Promise<string | null> {
  const forced = !app.isPackaged ? process.env[testVar] : undefined;
  if (forced) return forced;
  if (!mainWindow) return null;
  const pick = await dialog.showSaveDialog(mainWindow, options);
  return pick.canceled || !pick.filePath ? null : pick.filePath;
}

/** Can this copy replace itself? Not a development run, not the portable Windows build, not a Linux .deb. */
function canSelfUpdate(): boolean {
  if (!app.isPackaged) return false;
  if (process.platform === 'win32') return !process.env.PORTABLE_EXECUTABLE_FILE;
  if (process.platform === 'linux') return Boolean(process.env.APPIMAGE);
  return process.platform === 'darwin';
}

function makeAutoUpdater(): { updater: AutoUpdaterLike; supported: boolean; reason?: string } {
  const demo = !app.isPackaged && process.env.ARIADNE_DEMO_UPDATE_VERSION;
  if (demo) return { updater: createDemoUpdater(demo), supported: true };
  if (!canSelfUpdate()) return { updater: inertUpdater, supported: false };
  try {
    // Loaded only when it can be used, so a development run never touches the network.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { autoUpdater } = require('electron-updater') as typeof import('electron-updater');
    const s = autoUpdater.netSession;
    s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    return { updater: autoUpdater as unknown as AutoUpdaterLike, supported: true };
  } catch (e) {
    return { updater: inertUpdater, supported: false, reason: (e as Error).message };
  }
}

const sendInstallState = (s: InstallState) => mainWindow?.webContents.send('update:installing', s);
let installerInstance: Installer | undefined;
/** Built on first use, so starting the app never loads the updater library. */
function getInstaller(): Installer {
  if (!installerInstance) {
    const auto = makeAutoUpdater();
    installerInstance = new Installer({ updater: auto.updater, supported: auto.supported, unsupportedReason: auto.reason, status: () => updater.status(), onChange: sendInstallState });
  }
  return installerInstance;
}

// -------------------------------------------------------------------- IPC

function trusted(e: IpcMainInvokeEvent): boolean {
  const url = e.senderFrame?.url ?? '';
  try {
    return url.startsWith('file:') && resolve(fileURLToPath(url)) === resolve(indexHtml);
  } catch {
    return false;
  }
}

/** After the grace period the guide stays closed until the app is updated. These few calls still work. */
const OPEN_WHEN_UPDATE_REQUIRED = new Set(['vault:state', 'vault:saveRawCopy', 'vault:wipe']);

function handle<A extends unknown[], R>(channel: string, fn: (...args: A) => Promise<R> | R): void {
  ipcMain.handle(channel, async (e, ...args) => {
    if (!trusted(e)) throw new Error('Untrusted sender');
    if (updater.restricted && channel.startsWith('vault:') && !OPEN_WHEN_UPDATE_REQUIRED.has(channel)) return { ok: false, error: 'update-required' };
    try {
      return await fn(...(args as A));
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Something went wrong.' };
    }
  });
}

const exportOptionsSchema = z.object({ sections: z.array(z.string().max(30)).max(10), paperSize: z.enum(['A4', 'Letter']) });
const passphraseSchema = z.string().min(1).max(512);
const cardsSchema = z.object({ passphrase: passphraseSchema, needed: z.number().int().min(2).max(10), total: z.number().int().min(2).max(10) });
const READ_ONLY_MESSAGE = 'This version must be updated before it can make changes. You can still view and export everything.';

function registerIpc(): void {
  handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, dataDir, systemLocale: app.getLocale(), prefs: prefs.get() }));
  handle('prefs:set', (patch: unknown) => prefs.set(patch));
  handle('vault:state', () => store.state());
  const afterWrite = async (r: Promise<{ ok: boolean }>) => {
    const res = await r;
    if (res.ok) autoBackup.schedule(); // keep the chosen backup folder in step with the guide
    return res;
  };
  handle('vault:create', (vault: unknown, passphrase: unknown) => afterWrite(store.create(vault as never, passphrase === null ? null : passphraseSchema.parse(passphrase))));
  handle('vault:unlock', async (p: unknown) => {
    const r = await store.unlock(passphraseSchema.parse(p));
    return r.ok ? { ok: true } : { ok: false, error: r.error, data: { retryAfterMs: r.retryAfterMs } };
  });
  handle('vault:load', () => store.load());
  handle('vault:save', async (vault: unknown) => {
    if (updater.restricted) return { ok: false, error: READ_ONLY_MESSAGE };
    const r = await store.save(vault as never);
    if (r.ok) autoBackup.schedule();
    return r;
  });
  handle('vault:lock', () => store.lock());

  // Unlock with family key cards: the codes rebuild the passphrase, which then goes through the normal, rate-limited unlock.
  handle('vault:unlockWithCards', async (lines: unknown) => {
    const codes = z.array(z.string().max(2000)).max(12).parse(lines);
    let pass: string;
    try {
      pass = passphraseFromCodes(codes);
    } catch (e) {
      if (e instanceof CardsError) return { ok: false, error: e.code, data: { needed: e.needed, have: e.have } };
      throw e;
    }
    const r = await store.unlock(pass);
    return r.ok ? { ok: true } : { ok: false, error: 'wrong', data: { retryAfterMs: r.retryAfterMs } };
  });

  // Makes the printable key cards. The codes are written straight into a PDF and never sent to the interface.
  handle('vault:familyKeys', async (opts: unknown) => {
    const o = cardsSchema.parse(opts);
    if (o.needed > o.total) return { ok: false, error: 'The number of cards needed cannot be more than the total.' };
    const loaded = store.load();
    if (!loaded.ok || !loaded.data || !mainWindow) return { ok: false, error: 'The vault is locked.' };
    if (!(await store.verifyPassphrase(o.passphrase))) return { ok: false, error: 'wrong' };
    const { codes } = makeCards(o.passphrase, o.needed, o.total);
    const t = currentT();
    const target = await askSavePath({ title: 'Save the family key cards', defaultPath: join(app.getPath('documents'), 'Family key cards.pdf'), filters: [{ name: 'PDF document', extensions: ['pdf'] }] }, 'ARIADNE_TEST_CARDS_OUT');
    if (!target) return { ok: false, error: 'cancelled' };
    const pdf = await htmlToPdf(buildKeyCardsHtml({ owner: loaded.data.ownerName.trim(), codes, needed: o.needed, t }), loaded.data.settings.paperSize, t('kc.title'));
    await writeFile(target, pdf, { mode: 0o600 });
    if (!app.isPackaged && process.env.ARIADNE_TEST_CARDS_OUT) await writeFile(`${target}.txt`, codes.join('\n'), 'utf8'); // lets the automatic test read the codes
    return { ok: true, data: { path: target } };
  });

  handle('backup:status', () => autoBackup.status());
  handle('backup:choose', async () => {
    if (!mainWindow) return { ok: false, error: 'No window.' };
    const forced = !app.isPackaged ? process.env.ARIADNE_TEST_BACKUP_DIR : undefined; // automatic tests only
    let chosen = forced;
    if (!chosen) {
      const pick = await dialog.showOpenDialog(mainWindow, { title: 'Choose a folder for automatic copies', properties: ['openDirectory', 'createDirectory'] });
      if (pick.canceled || !pick.filePaths[0]) return { ok: false, error: 'cancelled' };
      chosen = pick.filePaths[0];
    }
    const problem = await checkWritableDir(chosen);
    if (problem) return { ok: false, error: problem };
    await prefs.set({ backupDir: chosen });
    const r = await autoBackup.copyNow();
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  });
  handle('backup:stop', async () => {
    await prefs.set({ backupDir: undefined });
    return { ok: true };
  });
  handle('backup:now', () => autoBackup.copyNow());
  handle('vault:setPassphrase', (p: unknown) => (updater.restricted ? { ok: false, error: READ_ONLY_MESSAGE } : afterWrite(store.setPassphrase(passphraseSchema.parse(p)))));
  handle('vault:removePassphrase', (p: unknown) => (updater.restricted ? { ok: false, error: READ_ONLY_MESSAGE } : afterWrite(store.removePassphrase(passphraseSchema.parse(p)))));
  handle('vault:wipe', () => store.wipe());

  handle('vault:exportBackup', async () => {
    if (!mainWindow) return { ok: false, error: 'No window.' };
    const pick = await dialog.showSaveDialog(mainWindow, {
      title: 'Save a backup',
      defaultPath: join(app.getPath('documents'), `Ariadne backup ${new Date().toISOString().slice(0, 10)}.ariadne`),
      filters: [{ name: 'Ariadne backup', extensions: ['ariadne'] }],
    });
    if (pick.canceled || !pick.filePath) return { ok: false, error: 'cancelled' };
    const r = await store.exportBackup(pick.filePath);
    return r.ok ? { ok: true, data: { encrypted: r.data?.encrypted ?? false, path: pick.filePath } } : r;
  });

  let pendingImport: string | null = null;
  handle('vault:importBackup', async (passphrase: unknown) => {
    if (updater.restricted) return { ok: false, error: READ_ONLY_MESSAGE };
    if (!mainWindow) return { ok: false, error: 'No window.' };
    if (passphrase === undefined || passphrase === null || !pendingImport) {
      const pick = await dialog.showOpenDialog(mainWindow, { title: 'Open a backup', properties: ['openFile'], filters: [{ name: 'Ariadne backup', extensions: ['ariadne', 'zhv', 'json'] }] });
      if (pick.canceled || !pick.filePaths[0]) return { ok: false, error: 'cancelled' };
      pendingImport = pick.filePaths[0];
    }
    const r = await store.importFrom(pendingImport, typeof passphrase === 'string' ? passphrase : undefined);
    if (r.ok && !r.data?.needsPassphrase) {
      pendingImport = null;
      autoBackup.schedule();
    }
    return r;
  });

  handle('vault:exportPdf', async (opts: unknown) => {
    const o: ExportOptions = exportOptionsSchema.parse(opts);
    const loaded = store.load();
    if (!loaded.ok || !loaded.data || !mainWindow) return { ok: false, error: 'The vault is locked.' };
    const target = await askSavePath({ title: 'Save the printable guide', defaultPath: join(app.getPath('documents'), 'Handover guide.pdf'), filters: [{ name: 'PDF document', extensions: ['pdf'] }] }, 'ARIADNE_TEST_PDF_OUT');
    if (!target) return { ok: false, error: 'cancelled' };
    const owner = loaded.data.ownerName.trim();
    const t = currentT();
    const pdf = await htmlToPdf(buildGuideHtml(loaded.data, o.sections, t), o.paperSize, t('pdf.footer', { name: owner || '' }).replace(/ - $/, ''));
    await writeFile(target, pdf, { mode: 0o600 });
    return { ok: true, data: { path: target } };
  });

  handle('vault:exportCalendar', async () => {
    if (!mainWindow) return { ok: false, error: 'No window.' };
    const pick = await dialog.showSaveDialog(mainWindow, {
      title: 'Save the reminder',
      defaultPath: join(app.getPath('documents'), 'Review handover guide.ics'),
      filters: [{ name: 'Calendar event', extensions: ['ics'] }],
    });
    if (pick.canceled || !pick.filePath) return { ok: false, error: 'cancelled' };
    await writeFile(pick.filePath, buildReviewCalendar(currentT()), 'utf8');
    return { ok: true, data: { path: pick.filePath } };
  });

  handle('vault:exportDates', async () => {
    const loaded = store.load();
    if (!loaded.ok || !loaded.data || !mainWindow) return { ok: false, error: 'The vault is locked.' };
    const t = currentT();
    const items = datedItems(loaded.data).map((i) => ({
      date: i.date,
      title: t('ics.item', { name: entryTitle(t, SECTIONS[i.section], i.entry), what: fieldLabel(t, i.section, i.key) }),
    }));
    if (items.length === 0) return { ok: false, error: 'none' };
    const target = await askSavePath({ title: 'Save the renewal dates', defaultPath: join(app.getPath('documents'), 'Renewal dates.ics'), filters: [{ name: 'Calendar events', extensions: ['ics'] }] }, 'ARIADNE_TEST_DATES_OUT');
    if (!target) return { ok: false, error: 'cancelled' };
    await writeFile(target, buildDatesCalendar(items), 'utf8');
    return { ok: true, data: { path: target, count: items.length } };
  });

  handle('update:status', () => updater.status());
  handle('update:checkNow', async () => {
    const s = await updater.check();
    mainWindow?.webContents.send('update:changed', s);
    return s;
  });
  handle('update:ackPrompt', async () => {
    const s = await updater.ackPrompt();
    mainWindow?.webContents.send('update:changed', s);
    return s;
  });
  handle('vault:saveRawCopy', async () => {
    const target = await askSavePath({ title: 'Save a copy of your file', defaultPath: join(app.getPath('documents'), `Ariadne file copy ${new Date().toISOString().slice(0, 10)}.ariadne`), filters: [{ name: 'Ariadne file', extensions: ['ariadne'] }] }, 'ARIADNE_TEST_RAWCOPY_OUT');
    if (!target) return { ok: false, error: 'cancelled' };
    const r = await store.copyRawTo(target);
    return r.ok ? { ok: true, data: { path: target } } : r;
  });
  handle('update:install', () => getInstaller().start());
  handle('update:installState', () => (installerInstance ? installerInstance.get() : blankInstallState(canSelfUpdate() || Boolean(!app.isPackaged && process.env.ARIADNE_DEMO_UPDATE_VERSION))));
  handle('update:restart', () => getInstaller().restart());
  handle('update:openDownload', async () => {
    const url = updater.status().downloadUrl;
    if (!url || !isSafeDownloadUrl(url)) return { ok: false, error: 'No download address available.' };
    await shell.openExternal(url);
    return { ok: true };
  });
}

// ------------------------------------------------------------- hardening

function hardenSessions(): void {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  s.setPermissionCheckHandler(() => false);
  // The interface itself must never talk to the network.
  s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] }, (_d, cb) => cb({ cancel: true }));
  const u = updateSession();
  u.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (e) => e.preventDefault());
  contents.on('will-redirect', (e) => e.preventDefault());
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

function restoredBounds(): { x?: number; y?: number; width: number; height: number } {
  const b = prefs.get().bounds;
  const fallback = { width: 1220, height: 800 };
  if (!b) return fallback;
  // only reuse the position if it is still on a connected screen
  const visible = screen.getAllDisplays().some((d) => b.x >= d.bounds.x - 50 && b.y >= d.bounds.y - 50 && b.x < d.bounds.x + d.bounds.width - 100 && b.y < d.bounds.y + d.bounds.height - 100);
  return visible ? b : fallback;
}

function createWindow(): void {
  const iconPath = join(__dirname, '../../build/icon.png');
  const win = new BrowserWindow({
    ...restoredBounds(),
    minWidth: 600,
    minHeight: 480,
    show: false,
    title: APP_NAME,
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    backgroundColor: '#eef2f1',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => win.show());
  let timer: NodeJS.Timeout | undefined;
  const remember = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (win.isDestroyed() || win.isMaximized() || win.isMinimized() || win.isFullScreen()) return;
      const r = win.getBounds();
      void prefs.set({ bounds: { x: r.x, y: r.y, width: r.width, height: r.height } });
    }, 600);
  };
  win.on('resize', remember);
  win.on('move', remember);
  win.on('closed', () => {
    mainWindow = null;
  });
  void win.loadFile(indexHtml);
}

function buildMenu(): void {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        { role: 'windowMenu' },
      ]),
    );
  } else {
    Menu.setApplicationMenu(null);
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    hardenSessions();
    buildMenu();
    registerIpc();
    // Guides made before the app was renamed live in the old folder: copy them over once.
    if (app.isPackaged || !process.env.ARIADNE_DATA_DIR) {
      await migrateLegacyData(dataDir, [join(dirname(dataDir), 'Zimo Handover'), join(dirname(dataDir), 'zimo-handover')]).catch(() => null);
    }
    // These three are independent, so they are read at the same time.
    const [openError] = await Promise.all([store.init().then(() => null, (e: Error) => e), updater.load(), prefs.load()]);
    if (openError) {
      dialog.showErrorBox('Ariadne cannot open its file', `${openError.message}\n\nYour file was left untouched. A copy of the previous version is next to it (vault.json.bak).`);
      app.exit(1);
      return;
    }
    createWindow();

    // A development run never calls out. Tests may switch checks on by providing their own signing key.
    if (app.isPackaged || testKey) {
      const runCheck = () => {
        void updater.check().then((s) => mainWindow?.webContents.send('update:changed', s));
      };
      setTimeout(runCheck, 4000);
      setInterval(runCheck, UPDATE_CHECK_INTERVAL_MS);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
