// Takes screenshots of the REAL app (real main process, real preload) for the README.
//   ARIADNE_DATA_DIR=/tmp/d SHOOT_SCENARIO=main SHOOT_OUT=docs/raw xvfb-run electron --no-sandbox scripts/shoot.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.commandLine.appendSwitch('force-device-scale-factor', '2');
app.disableHardwareAcceleration();
app.getVersion = () => require('../package.json').version;

const scenario = process.env.SHOOT_SCENARIO;
const out = path.resolve(process.env.SHOOT_OUT || 'docs/raw');
fs.mkdirSync(out, { recursive: true });
const only = process.env.SHOOT_ONLY;
const shots = require('./shots-spec.cjs').filter((s) => s.scenario === scenario && (!only || only.split(',').includes(s.id)));
const errors = [];

require('../dist/main/index.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HELPERS = `
window.__h = {
  vis: (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
  click(text, scope) {
    const els = Array.from(document.querySelectorAll(scope || 'button, .btn, a, label'));
    const el = els.find((e) => this.vis(e) && e.textContent.replace(/\\s+/g, ' ').trim().startsWith(text));
    if (!el) throw new Error('click target not found: ' + text);
    el.click(); return true;
  },
  type(label, value) {
    const lab = Array.from(document.querySelectorAll('.field-label')).find((e) => this.vis(e) && e.textContent.trim().startsWith(label));
    if (!lab) throw new Error('field not found: ' + label);
    const input = lab.closest('.field').querySelector('input, textarea, select');
    const proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  },
  key(k) { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); return true; },
  area(value) { const i = document.querySelector('.dialog textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(i, value); i.dispatchEvent(new Event('input', { bubbles: true })); return true; },
  rect(sel) {
    let el;
    if (sel.startsWith('field:')) { const lab = Array.from(document.querySelectorAll('.field-label')).find((e) => this.vis(e) && e.textContent.trim().startsWith(sel.slice(6))); el = lab && lab.closest('.field'); }
    else el = Array.from(document.querySelectorAll(sel)).find((e) => this.vis(e));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  },
};`;

async function run() {
  let win;
  for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; await sleep(100); }
  if (!win) throw new Error('no window');
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) errors.push(message); });
  win.setContentSize(1280, 800);
  await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r()));
  await sleep(900);
  const js = (code) => win.webContents.executeJavaScript(code);
  await js(HELPERS + ';0');

  for (const shot of shots) {
    for (const step of shot.steps) {
      if (step.click) await js(`window.__h.click(${JSON.stringify(step.click)}, ${JSON.stringify(step.scope || null)})`);
      if (step.type) await js(`window.__h.type(${JSON.stringify(step.type[0])}, ${JSON.stringify(step.type[1])})`);
      if (step.scrollBottom) await js(`(() => { const e = document.querySelector(${JSON.stringify(step.scrollBottom)}); e.scrollTop = e.scrollHeight; return 0; })()`);
      if (step.clickSel) await js(`document.querySelector(${JSON.stringify(step.clickSel)}).click()`);
      if (step.resize) win.setContentSize(step.resize[0], step.resize[1]);
      if (step.select) await js(`(() => { const s = document.querySelector('[data-annot=language-select]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(step.select)}); s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
      if (step.key) await js(`window.__h.key(${JSON.stringify(step.key)})`);
      if (step.scrollTo) await js(`(() => { const e = document.querySelector(${JSON.stringify(step.scrollTo)}); e.scrollIntoView({ block: 'start' }); return 0; })()`);
      if (step.areaFromFile) { const lines = fs.readFileSync(step.areaFromFile[0], 'utf8').split('\n').slice(step.areaFromFile[1], step.areaFromFile[2]); await js(`window.__h.area(${JSON.stringify(lines.join('\n'))})`); }
      if (step.pick) await js(`(() => { const el = Array.from(document.querySelectorAll(${JSON.stringify(step.pick[0])})).find((e) => e.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(step.pick[1])})); if (!el) throw new Error('pick target not found: ' + ${JSON.stringify(step.pick[1])}); el.click(); return 0; })()`);
      await sleep(step.wait || 150);
    }
    await sleep(350);
    const rects = [];
    for (const a of shot.annots) rects.push(await js(`window.__h.rect(${JSON.stringify(a.sel)})`));
    const missing = shot.annots.filter((_, i) => !rects[i]).map((a) => a.sel);
    if (missing.length) errors.push(`[${shot.id}] selectors not found: ${missing.join(', ')}`);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, `${shot.id}.png`), img.toPNG());
    fs.writeFileSync(path.join(out, `${shot.id}.json`), JSON.stringify({ rects, size: img.getSize() }));
    console.log('shot', shot.id, img.getSize());
  }
  if (errors.length) console.log('PROBLEMS:\n' + errors.join('\n'));
  else console.log('no console errors');
  app.exit(0);
}

app.whenReady().then(() => run().catch((e) => { console.error('HARNESS FAILED', e); app.exit(1); }));
