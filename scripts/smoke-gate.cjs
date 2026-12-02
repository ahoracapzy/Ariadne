// Real-app check of the update rules: the reminder box (every other day) and the update-required screen.
//   SMOKE_GATE_PHASE=1 -> grace period, reminder box opens;   SMOKE_GATE_PHASE=2 -> grace over, the app will not open.
const { app, BrowserWindow } = require('electron');
const { generateKeyPairSync, sign } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const phase = process.env.SMOKE_GATE_PHASE || '1';
const dir = process.env.ARIADNE_DATA_DIR;
fs.mkdirSync(dir, { recursive: true });
const day = 86_400_000;
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
fs.writeFileSync(path.join(dir, 'test-public.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
const payload = JSON.stringify({ schema: 1, seq: 1000, published_at: new Date(Date.now() - 40 * day).toISOString(), latest_version: '9.9.9', min_version: '9.9.9', notice_days: 2, enforce_after_days: 10, title: 'Version 9.9.9', notes: ['A test note.'], download_url: 'https://github.com/ahoracapzy/Ariadne/releases/latest' });
const raw = JSON.stringify({ alg: 'ed25519', payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') });
// The update was published 40 days ago, but this computer only saw it 3 days ago (phase 1) or 11 days ago (phase 2).
const pendingSince = new Date(Date.now() - (phase === '1' ? 3 : 11) * day).toISOString();
fs.writeFileSync(path.join(dir, 'update-state.json'), JSON.stringify({ raw, highestSeq: 1000, lastCheckedAt: new Date().toISOString(), pendingSince, lastPromptAt: null }));
// A locked (encrypted) guide, so the copy can be compared byte for byte without ever opening it.
if (phase === '2') fs.writeFileSync(path.join(dir, 'vault.json'), JSON.stringify({ format: 'ariadne-vault', version: 1, encrypted: true, kdf: { name: 'scrypt', N: 32768, r: 8, p: 1, salt: Buffer.alloc(16, 1).toString('base64') }, cipher: 'aes-256-gcm', iv: Buffer.alloc(12, 2).toString('base64'), tag: Buffer.alloc(16, 3).toString('base64'), data: Buffer.from('sealed').toString('base64') }));
process.env.ARIADNE_DEMO_UPDATE_VERSION = '9.9.9'; // a pretend downloader, so the Install button is offered
process.env.ARIADNE_TEST_UPDATE_KEY = path.join(dir, 'test-public.pem');
process.env.ARIADNE_TEST_RAWCOPY_OUT = path.join(dir, 'copy.ariadne');
app.disableHardwareAcceleration();
app.getVersion = () => require('../package.json').version;
require('../dist/main/index.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, msg) => { console.log(ok ? 'PASS' : 'FAIL', msg); if (!ok) problems.push(msg); };
const HELPERS = `window.__h = {
  vis: (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
  click(text, scope) { const el = Array.from(document.querySelectorAll(scope || 'button, .btn, a, label')).find((e) => this.vis(e) && e.textContent.replace(/\\\\s+/g, ' ').trim().startsWith(text)); if (!el) throw new Error('not found: ' + text); el.click(); return true; },
  text: () => document.body.innerText,
};;0`;

app.whenReady().then(async () => {
  try {
    let win; for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; await sleep(100); }
    const errs = []; win.webContents.on('console-message', (_e, l, m) => { if (l >= 2 && !m.includes('Content Security Policy')) errs.push(m); });
    await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r()));
    await sleep(1200);
    const js = (c) => win.webContents.executeJavaScript(c);
    await js(HELPERS);
    const text = () => js('window.__h.text()');
    let t = await text();
    if (phase === '1') {
      check(t.includes('Please update Ariadne') && t.includes('7 more days'), 'the reminder box opens, and counts from the first sighting (7 days left, not from the publish date)');
      check(t.includes('Install now') && t.includes('Remind me later'), 'it offers to install now or to be reminded later');
      await js(`window.__h.click('Remind me later', '.dialog-foot button')`); await sleep(600);
      t = await text();
      check(!t.includes('Please update Ariadne'), 'closing the box hides it');
      check(t.includes('Get started') || t.includes('Welcome'), 'the app is still usable during the grace period');
      const st = await js('window.ariadne.update.status().then((s) => s.promptDue + "/" + s.level)');
      check(st === 'false/available', 'it does not open again today: ' + st);
    } else {
      check(t.includes('Update required') && t.includes('9.9.9'), 'after the grace period the app shows only the update screen');
      check(t.includes('Install now') && t.includes('Save a copy of my file first') && t.includes('An update never changes or deletes it'), 'it offers the update, a safe copy of the file, and says the guide is safe');
      const load = await js('window.ariadne.vault.load()');
      check(load.ok === false && load.error === 'update-required', 'the guide cannot be opened through the app until it is updated: ' + JSON.stringify(load));
      const unlock = await js('window.ariadne.vault.unlock("whatever long passphrase")');
      check(unlock.ok === false && unlock.error === 'update-required', 'unlocking is refused too');
      const save = await js('window.ariadne.vault.save({})');
      check(save.ok === false, 'saving is refused');
      await js(`window.__h.click('Save a copy of my file first')`); await sleep(800);
      check(fs.existsSync(path.join(dir, 'copy.ariadne')), 'the file can still be copied out before updating');
      check(fs.readFileSync(path.join(dir, 'copy.ariadne'), 'utf8') === fs.readFileSync(path.join(dir, 'vault.json'), 'utf8'), 'the copy is the exact file, untouched');
    }
    check(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  } catch (e) { problems.push('exception: ' + e.message); console.log('FAIL (exception)', e.message); }
  console.log(problems.length ? `\n${problems.length} PROBLEM(S)` : '\nALL PASSED');
  app.exit(problems.length ? 1 : 0);
});
