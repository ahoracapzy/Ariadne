// End-to-end check of the real app: create with passphrase, add data, restart, unlock.
//   SMOKE_PHASE=1|2 ARIADNE_DATA_DIR=/tmp/smoke xvfb-run electron --no-sandbox scripts/smoke.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
app.disableHardwareAcceleration();
app.getVersion = () => require('../package.json').version;
require('../dist/main/index.js');

const phase = process.env.SMOKE_PHASE;
const dir = process.env.ARIADNE_DATA_DIR;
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
  const js = async (c) => { try { return await win.webContents.executeJavaScript(c); } catch (e) { throw new Error('step failed: ' + c.slice(0, 90) + ' => ' + (await win.webContents.executeJavaScript('window.__lastErr||""').catch(() => ''))); } };
  await js(HELPERS);
  const file = path.join(dir, 'vault.json');
  const text = async () => js('window.__h.text()');

  if (phase === '1') {
    check((await text()).includes('Write the guide your family would need'), 'welcome screen shows on first run');
    await js(`window.__h.click('Get started')`); await sleep(200);
    await js(`window.__h.type('Your name', 'Test Person')`);
    await js(`window.__h.click('Continue')`); await sleep(200);
    await js(`window.__h.type('Passphrase', 'short')`); await js(`window.__h.type('Repeat passphrase', 'short')`);
    check(await js(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Create with passphrase')).disabled`), 'a too-short passphrase cannot be submitted');
    await js(`window.__h.type('Passphrase', 'correct horse battery')`); await js(`window.__h.type('Repeat passphrase', 'correct horse battery')`);
    await js(`window.__h.click('Create with passphrase')`); await sleep(1500);
    check((await text()).includes('Overview'), 'dashboard opens after setup');
    await js(`window.__h.click('Who to call', '.nav-item')`); await sleep(200);
    await js(`window.__h.click('Add person')`); await sleep(300);
    await js(`window.__h.type('Name', 'Zebediah Quux')`); await js(`window.__h.type('Phone', '+1 555 0100')`);
    await js(`window.__h.click('Add person', '.form-actions button')`); await sleep(1200);
    check((await text()).includes('Zebediah Quux'), 'new entry appears in the list');
    const disk = fs.readFileSync(file, 'utf8');
    check(JSON.parse(disk).encrypted === true, 'file on disk is encrypted');
    check(!disk.includes('Zebediah') && !disk.includes('Test Person'), 'no plain text appears in the file on disk');
    check((await text()).includes('All changes saved'), 'save indicator says saved');
    await js(`window.__h.click('Lock now')`); await sleep(500);
    check((await text()).includes('Your guide is locked'), 'lock button locks the app');
    await js(`window.__h.type('Passphrase', 'wrong wrong wrong')`); await js(`window.__h.click('Unlock')`); await sleep(1200);
    check((await text()).includes('did not work'), 'wrong passphrase is rejected');
  } else {
    check((await text()).includes('Your guide is locked'), 'app starts locked after restart');
    await js(`window.__h.type('Passphrase', 'correct horse battery')`); await js(`window.__h.click('Unlock')`); await sleep(1500);
    check((await text()).includes('Overview'), 'right passphrase opens the app');
    await js(`window.__h.click('Who to call', '.nav-item')`); await sleep(300);
    check((await text()).includes('Zebediah Quux'), 'data survived the restart');
    await js(`window.__h.click('Print and backup', '.nav-item')`); await sleep(300);
    check((await text()).includes('Save as PDF') && (await text()).includes('Save calendar reminder'), 'export screen is available');
    await js(`window.__h.click('Settings', '.nav-item')`); await sleep(300);
    check((await text()).includes('Encrypted'), 'settings show the file is encrypted');
    const api = await js(`Promise.all([window.ariadne.update.status(), window.ariadne.info()]).then(([u, i]) => JSON.stringify({ level: u.level, configured: u.configured, v: i.version }))`);
    const st = JSON.parse(api);
    check(st.level === 'none' && st.configured === true, 'update check points at the release page but a development run makes no request: ' + api);
    const nav = await js(`(async () => { try { const r = await fetch('https://example.org'); return 'LOADED ' + r.status; } catch (e) { return 'blocked'; } })()`);
    check(nav === 'blocked', 'the interface cannot make network requests (CSP): ' + nav);
    const ipc = await js(`typeof window.require + '/' + typeof window.process + '/' + typeof window.ariadne`);
    check(ipc === 'undefined/undefined/object', 'renderer has no Node access, only the ariadne API: ' + ipc);
  }
  check(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(problems.length ? `\n${problems.length} PROBLEM(S)` : '\nALL PASSED');
  app.exit(problems.length ? 1 : 0);
  } catch (e) { console.log('FAIL (exception)', e.message); app.exit(1); }
});
