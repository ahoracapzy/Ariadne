// End-to-end check of installing an update from inside the real app, with a pretend downloader.
//   ARIADNE_DATA_DIR=/tmp/x node_modules/.bin/electron scripts/smoke-update.cjs      (bash scripts/verify.sh runs it)
// It signs a notice with a throwaway key, lets the app read it from its cache (no network), and clicks through:
// update box -> Install now -> progress -> Restart to finish.
const { app, BrowserWindow } = require('electron');
const { generateKeyPairSync, sign } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const dir = process.env.ARIADNE_DATA_DIR;
fs.mkdirSync(dir, { recursive: true });
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const keyFile = path.join(dir, 'test-public.pem');
fs.writeFileSync(keyFile, publicKey.export({ type: 'spki', format: 'pem' }));
const payload = JSON.stringify({ schema: 1, seq: 1000, published_at: new Date().toISOString(), latest_version: '9.9.9', min_version: '0.0.1', notice_days: 7, enforce_after_days: 20, title: 'Version 9.9.9 is available', notes: ['A test note.'], download_url: 'https://github.com/ahoracapzy/Ariadne/releases/latest' });
const raw = JSON.stringify({ alg: 'ed25519', payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') });
fs.writeFileSync(path.join(dir, 'update-state.json'), JSON.stringify({ raw, highestSeq: 1000, lastCheckedAt: new Date().toISOString() }));
process.env.ARIADNE_TEST_UPDATE_KEY = keyFile;
process.env.ARIADNE_DEMO_UPDATE_VERSION = '9.9.9';

app.disableHardwareAcceleration();
app.getVersion = () => require('../package.json').version;
require('../dist/main/index.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, msg) => { console.log(ok ? 'PASS' : 'FAIL', msg); if (!ok) problems.push(msg); };
const HELPERS = `window.addEventListener('error', (e) => { window.__lastErr = e.message; });
window.__h = {
  vis: (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
  click(text, scope) { const el = Array.from(document.querySelectorAll(scope || 'button, .btn, a, label')).find((e) => this.vis(e) && e.textContent.replace(/\\s+/g, ' ').trim().startsWith(text)); if (!el) throw new Error('not found: ' + text); el.click(); return true; },
  type(label, value) { const lab = Array.from(document.querySelectorAll('.field-label')).find((e) => this.vis(e) && e.textContent.trim().startsWith(label)); if (!lab) throw new Error('field: ' + label); const i = lab.closest('.field').querySelector('input, textarea, select'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); return true; },
  text: () => document.body.innerText,
};;0`;

app.whenReady().then(async () => {
  try {
    let win; for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; await sleep(100); }
    const errs = []; win.webContents.on('console-message', (_e, l, m) => { if (l >= 2 && !m.includes('Content Security Policy')) errs.push(m); });
    await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r()));
    await sleep(800);
    const js = (c) => win.webContents.executeJavaScript(c);
    await js(HELPERS);
    const text = () => js('window.__h.text()');
    await js(`window.__h.click('Get started')`); await sleep(200);
    await js(`window.__h.type('Your name', 'Update Tester')`);
    await js(`window.__h.click('Continue')`); await sleep(200);
    await js(`window.__h.click('Skip for now')`); await sleep(1200);
    let t = await text();
    check(t.includes('Version 9.9.9 is available'), 'the signed notice is shown in the update box');
    check(t.includes('Install now'), 'the box offers to install inside the app');
    await js(`window.__h.click('Install now')`);
    await sleep(500);
    t = await text();
    check(/Downloading\.\.\. \d+%|Preparing/.test(t), 'a progress indicator appears while downloading: ' + (t.match(/Downloading\.\.\. \d+%|Preparing\.\.\./) || ['none'])[0]);
    await sleep(1800);
    t = await text();
    check(t.includes('Restart to finish'), 'after the download the button says Restart to finish');
    const st = await js(`window.ariadne.update.installState().then((s) => s.phase + '/' + s.supported)`);
    check(st === 'ready/true', 'install state is ready: ' + st);
    await js(`window.__h.click('Restart to finish')`); await sleep(500);
    check(BrowserWindow.getAllWindows().length === 1, 'the pretend restart leaves the window alone in this test');
    check(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  } catch (e) { problems.push('exception: ' + e.message); console.log('FAIL (exception)', e.message); }
  console.log(problems.length ? `\n${problems.length} PROBLEM(S)` : '\nALL PASSED');
  app.exit(problems.length ? 1 : 0);
});
