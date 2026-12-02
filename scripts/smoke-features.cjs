// End-to-end check of the newer features in the real app: renewal dates, digital legacy, automatic copies,
// printable guide, family key cards and opening the guide with them.
//   ARIADNE_DATA_DIR=/tmp/x xvfb-run electron --no-sandbox scripts/smoke-features.cjs   (bash scripts/verify.sh runs it)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const dir = process.env.ARIADNE_DATA_DIR;
fs.mkdirSync(dir, { recursive: true });
const out = (n) => path.join(dir, n);
process.env.ARIADNE_TEST_PDF_OUT = out('guide.pdf');
process.env.ARIADNE_TEST_DATES_OUT = out('dates.ics');
process.env.ARIADNE_TEST_CARDS_OUT = out('cards.pdf');
process.env.ARIADNE_TEST_BACKUP_DIR = out('usb');
app.disableHardwareAcceleration();
app.getVersion = () => require('../package.json').version;
require('../dist/main/index.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (ok, msg) => { console.log(ok ? 'PASS' : 'FAIL', msg); if (!ok) problems.push(msg); };
const waitFor = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* keep waiting */ } await sleep(200); } return false; };

const HELPERS = `window.addEventListener('error', (e) => { window.__lastErr = e.message; });
window.__h = {
  vis: (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
  click(text, scope) { const el = Array.from(document.querySelectorAll(scope || 'button, .btn, a, label')).find((e) => this.vis(e) && e.textContent.replace(/\\\\s+/g, ' ').trim().startsWith(text)); if (!el) throw new Error('not found: ' + text); el.click(); return true; },
  type(label, value) { const lab = Array.from(document.querySelectorAll('.field-label')).find((e) => this.vis(e) && e.textContent.trim().startsWith(label)); if (!lab) throw new Error('field: ' + label); const i = lab.closest('.field').querySelector('input, textarea, select'); const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : i.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, value); i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; },
  area(value) { const i = document.querySelector('.dialog textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); return true; },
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
    const text = () => js('window.__h.text()');
    const nav = async (label) => { await js(`window.__h.click(${JSON.stringify(label)}, '.nav-item')`); await sleep(350); };
    const PASS = 'correct horse battery';

    // ---- set up a protected guide
    await js(`window.__h.click('Get started')`); await sleep(200);
    await js(`window.__h.type('Your name', 'Feature Tester')`);
    await js(`window.__h.click('Continue')`); await sleep(200);
    await js(`window.__h.type('Passphrase', ${JSON.stringify(PASS)})`); await js(`window.__h.type('Repeat passphrase', ${JSON.stringify(PASS)})`);
    await js(`window.__h.click('Create with passphrase')`); await sleep(1500);
    let t = await text();
    check(t.includes('Overview') && t.includes('Set up the legacy tools'), 'dashboard suggests setting up the legacy tools');

    // ---- a document with an expiry date
    const soon = new Date(); soon.setDate(soon.getDate() + 20);
    const iso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
    await nav('Important documents');
    await js(`window.__h.click('Add document')`); await sleep(300);
    await js(`window.__h.type('Document', 'Passport')`);
    await js(`window.__h.type('Expires or renew by', ${JSON.stringify(iso)})`);
    await js(`window.__h.click('Add document', '.form-actions button')`); await sleep(1200);
    t = await text();
    check(t.includes('Passport') && t.includes('In 20 days'), 'the document shows how soon it expires');
    await nav('Overview');
    t = await text();
    check(t.includes('Coming up') && t.includes('Passport'), 'the overview lists it under "Coming up"');

    // ---- digital legacy
    await nav('Digital legacy');
    t = await text();
    check(t.includes('Apple: Legacy Contact') && t.includes('Google: Inactive Account Manager') && t.includes('Password manager: emergency access'), 'legacy screen lists the platform tools');
    await js(`window.__h.click('I have set this up')`); await sleep(200);
    await js(`window.__h.type('Who did you choose?', 'My sister Anna')`); await sleep(600);
    await nav('Overview');
    check(!(await text()).includes('Set up the legacy tools'), 'the legacy suggestion disappears once one is set up');

    // ---- settings: access info, automatic copies
    await nav('Settings');
    t = await text();
    check(t.includes('How your family opens the digital copy') && t.includes('Family key cards') && t.includes('Automatic copies'), 'settings show the access, family key and automatic copy panels');
    await js(`window.__h.type('Where is the file or backup kept?', 'USB stick in the desk drawer')`);
    await js(`window.__h.click('Choose folder')`);
    check(await waitFor(() => fs.existsSync(out('usb/Ariadne backup.ariadne'))), 'choosing a folder saves a first automatic copy');
    await sleep(500);
    t = await text();
    check(t.includes('Copies go to:') && t.includes('Last copy:'), 'settings show the folder and the time of the last copy');
    const copy1 = fs.readFileSync(out('usb/Ariadne backup.ariadne'), 'utf8');
    check(JSON.parse(copy1).encrypted === true && !copy1.includes('Passport') && !copy1.includes('Feature Tester'), 'the automatic copy is encrypted too');
    check(fs.readdirSync(out('usb')).some((f) => /^Ariadne backup \d{4}-\d{2}-\d{2}\.ariadne$/.test(f)), 'a dated copy is kept as well');

    // a change is copied again on its own
    await js(`window.__h.type('Where is the file or backup kept?', 'USB stick in the desk drawer, copy at the bank')`);
    const before = fs.statSync(out('usb/Ariadne backup.ariadne')).mtimeMs;
    check(await waitFor(() => fs.statSync(out('usb/Ariadne backup.ariadne')).mtimeMs > before, 15000), 'a later change is copied automatically a few seconds after');

    // ---- family key cards
    await js(`window.__h.click('Create key cards')`); await sleep(400);
    await js(`window.__h.type('Passphrase', 'not the right one')`);
    await js(`window.__h.click('Save the cards', '.dialog button')`); await sleep(1500);
    check((await text()).includes('did not work'), 'key cards are refused with the wrong passphrase');
    await js(`window.__h.type('Passphrase', ${JSON.stringify(PASS)})`);
    await js(`window.__h.click('Save the cards', '.dialog button')`);
    check(await waitFor(() => fs.existsSync(out('cards.pdf.txt')), 30000), 'key cards are made with the right passphrase');
    await sleep(800);
    const codes = fs.readFileSync(out('cards.pdf.txt'), 'utf8').split('\n');
    check(codes.length === 5 && codes.every((c) => /^[0-9A-Z]{5}(-[0-9A-Z]{1,5})+$/.test(c)), 'five card codes were produced');
    const cardPdf = fs.readFileSync(out('cards.pdf'));
    check(cardPdf.subarray(0, 5).toString() === '%PDF-' && cardPdf.length > 3000, 'the cards were written as a real PDF');
    check(!(await text()).includes(codes[0]), 'the codes are never shown on screen');
    check((await text()).includes('Cards made on'), 'settings remember when the cards were made');

    // ---- printable guide and renewal dates
    await nav('Print and backup');
    await js(`window.__h.click('Save as PDF')`);
    check(await waitFor(() => fs.existsSync(out('guide.pdf')), 30000), 'the printable guide is created');
    await sleep(500);
    const pdf = fs.readFileSync(out('guide.pdf'));
    check(pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 5000, 'the guide is a real PDF');
    check(!fs.readdirSync(require('node:os').tmpdir()).some((f) => f.startsWith('ariadne-pdf-')), 'no readable copy of the guide is left in the temporary folder');
    await js(`window.__h.click('Save renewal dates')`);
    check(await waitFor(() => fs.existsSync(out('dates.ics')) && fs.readFileSync(out('dates.ics'), 'utf8').includes('END:VCALENDAR')), 'the renewal calendar is created');
    const ics = fs.readFileSync(out('dates.ics'), 'utf8');
    check(ics.includes('SUMMARY:Passport: Expires or renew by') && ics.includes('TRIGGER:-P14D') && ics.includes(`DTSTART;VALUE=DATE:${iso.replace(/-/g, '')}`), 'the calendar has the passport with a reminder');

    // ---- open with the cards
    await js(`window.__h.click('Lock now')`); await sleep(600);
    check((await text()).includes('Your guide is locked'), 'the guide locks');
    await js(`window.__h.click('Use family key cards')`); await sleep(300);
    await js(`window.__h.area(${JSON.stringify(codes.slice(0, 2).join('\n'))})`);
    await js(`window.__h.click('Unlock', '.dialog button')`); await sleep(500);
    check((await text()).includes('You need 3 cards'), 'two cards are not enough, and the screen says how many are needed');
    const typo = codes[2].slice(0, 6) + (codes[2][6] === 'A' ? 'B' : 'A') + codes[2].slice(7);
    await js(`window.__h.area(${JSON.stringify([codes[0], codes[1], typo].join('\n'))})`);
    await js(`window.__h.click('Unlock', '.dialog button')`); await sleep(500);
    check((await text()).includes('has a typo'), 'a mistyped code is pointed out');
    await js(`window.__h.area(${JSON.stringify([codes[4].toLowerCase(), codes[1], codes[3]].join('\n'))})`);
    await js(`window.__h.click('Unlock', '.dialog button')`); await sleep(1800);
    t = await text();
    check(t.includes('Overview') && !t.includes('Your guide is locked'), 'three cards open the guide');
    await nav('Important documents');
    check((await text()).includes('Passport'), 'the data is all there');

    // ---- changing the passphrase retires the old cards
    await nav('Settings');
    await js(`window.__h.click('Change passphrase')`); await sleep(300);
    await js(`window.__h.type('New passphrase', 'a brand new passphrase')`); await js(`window.__h.type('Repeat', 'a brand new passphrase')`);
    await js(`window.__h.click('Save passphrase')`); await sleep(2500);
    t = await text();
    check(!t.includes('Cards made on'), 'after a passphrase change the old key cards are no longer listed as valid');

    check(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  } catch (e) { problems.push('exception: ' + e.message); console.log('FAIL (exception)', e.message); }
  console.log(problems.length ? `\n${problems.length} PROBLEM(S)` : '\nALL PASSED');
  app.exit(problems.length ? 1 : 0);
});
