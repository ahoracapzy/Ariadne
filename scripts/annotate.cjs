// Draws numbered arrows and explanations around the raw screenshots.
//   xvfb-run -s "-screen 0 5000x6000x24" electron --no-sandbox scripts/annotate.cjs en docs/raw docs/images
//   ... annotate.cjs fa docs/raw /tmp/review-fa      (Persian, for private review only)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

app.commandLine.appendSwitch('force-device-scale-factor', '2');
app.disableHardwareAcceleration();
app.on('window-all-closed', () => undefined);

const [lang, rawDir, outDir] = process.argv.slice(-3);
const root = path.resolve(__dirname, '..');
const spec = require('./shots-spec.cjs');
fs.mkdirSync(outDir, { recursive: true });
const fontUrl = (p) => pathToFileURL(path.join(root, 'node_modules', p)).href;
const rtl = lang === 'fa';

const PAGE = (data) => `<!doctype html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
@font-face{font-family:Fig;src:url(${fontUrl('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')});font-weight:100 900}
@font-face{font-family:Bric;src:url(${fontUrl('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')});font-weight:100 900}
@font-face{font-family:Vaz;src:url(${fontUrl('vazirmatn/fonts/webfonts/Vazirmatn[wght].woff2')});font-weight:100 900}
:root{--o:#e8590c}
*{box-sizing:border-box}
body{margin:0;background:#dfe8e7;font-family:${rtl ? "Vaz" : "Fig"},system-ui,sans-serif;color:#12212b;position:relative}
.head{position:absolute;left:0;right:0;top:0;height:${data.headH}px;padding:26px 40px 0}
.head h1{margin:0;font:700 30px/1.15 ${rtl ? 'Vaz' : 'Bric'},sans-serif;letter-spacing:-.01em}
.head p{margin:8px 0 0;font-size:16px;color:#43555f;max-width:1100px}
.brand{position:absolute;top:30px;${rtl ? 'left' : 'right'}:40px;font:600 15px Fig;color:#0e5d61;direction:ltr}
.shot{position:absolute;left:${data.ML}px;top:${data.headH}px;width:${data.w}px;height:${data.h}px;border-radius:10px;box-shadow:0 0 0 1px #9fb3b2,0 18px 50px rgba(8,30,35,.28);overflow:hidden;background:#fff}
.shot img{display:block;width:100%;height:100%}
.hl{position:absolute;border:3px solid var(--o);border-radius:9px;box-shadow:0 0 0 3px rgba(255,255,255,.55)}
.num{position:absolute;width:28px;height:28px;border-radius:50%;background:var(--o);color:#fff;font:700 15px Fig;display:grid;place-items:center;box-shadow:0 0 0 3px #fff;direction:ltr}
.card{position:absolute;width:${data.cardW}px;background:#fff;border-radius:12px;padding:12px 14px;display:flex;gap:11px;align-items:flex-start;box-shadow:0 1px 2px rgba(0,0,0,.12),0 8px 22px rgba(8,30,35,.14);font-size:${rtl ? 15 : 15}px;line-height:${rtl ? 1.75 : 1.45}}
.card .num{position:static;flex:none;box-shadow:none;margin-top:1px}
svg{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}
</style></head><body><div class="head"><h1></h1><p></p></div><div class="brand">Ariadne</div><div class="shot"><img></div><svg></svg><script>window.DATA=${JSON.stringify(data)};</script></body></html>`;

async function renderOne(win, s) {
  const isStatic = s.scenario === 'static';
  const imgPath = isStatic ? path.join(root, s.image) : path.join(rawDir, `${s.id}.png`);
  const dpr = isStatic ? s.dpr : 2;
  const png = fs.readFileSync(imgPath);
  const natW = png.readUInt32BE(16), natH = png.readUInt32BE(20);
  const w = natW / dpr, h = natH / dpr;
  const rects = isStatic ? s.rects : JSON.parse(fs.readFileSync(path.join(rawDir, `${s.id}.json`), 'utf8')).rects;
  const data = { ML: 380, headH: 118, cardW: 330, w, h, imgUrl: pathToFileURL(imgPath).href, title: s.title[lang], sub: s.sub[lang], annots: s.annots.map((a, i) => ({ text: a[lang], rect: rects[i] })).filter((a) => a.rect) };
  const file = path.join(require('node:os').tmpdir(), `annot-${process.pid}.html`);
  fs.writeFileSync(file, PAGE(data));
  await win.loadFile(file);
  const size = await win.webContents.executeJavaScript(`(${LAYOUT.toString()})()`);
  await new Promise((r) => setTimeout(r, 350));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size.w, height: size.h });
  fs.writeFileSync(path.join(outDir, `${s.id}.png`), img.toPNG());
  console.log('annotated', lang, s.id, size);
}

// Runs inside the page: places cards, highlights and arrows, returns the final size.
function LAYOUT() {
  const D = window.DATA, rtl = document.documentElement.dir === 'rtl';
  document.querySelector('.head h1').textContent = D.title;
  document.querySelector('.head p').textContent = D.sub;
  document.querySelector('.shot img').src = D.imgUrl;
  const W = D.ML * 2 + D.w, svg = document.querySelector('svg'), NS = 'http://www.w3.org/2000/svg';
  const mid = D.w / 2;
  const items = D.annots.map((a, i) => ({ i, a, side: a.rect.x + a.rect.w / 2 < mid ? 'L' : 'R' }));
  // keep both columns reasonably balanced
  for (const side of ['L', 'R']) {
    const mine = items.filter((x) => x.side === side), other = side === 'L' ? 'R' : 'L';
    while (mine.length > Math.ceil(items.length / 2) + 1) { const m = mine.pop(); m.side = other; }
  }
  const body = document.body;
  const place = (side) => {
    const col = items.filter((x) => x.side === side).sort((p, q) => p.a.rect.y + p.a.rect.h / 2 - (q.a.rect.y + q.a.rect.h / 2));
    let prevBottom = D.headH + 4;
    for (const it of col) {
      const card = document.createElement('div'); card.className = 'card';
      const n = document.createElement('span'); n.className = 'num'; n.textContent = String(it.i + 1);
      const t = document.createElement('div'); t.textContent = it.a.text;
      card.append(n, t);
      card.style.left = (side === 'L' ? 26 : D.ML + D.w + 24) + 'px';
      body.appendChild(card);
      const cy = D.headH + it.a.rect.y + it.a.rect.h / 2;
      let top = Math.max(cy - card.offsetHeight / 2, prevBottom + 14);
      card.style.top = top + 'px';
      prevBottom = top + card.offsetHeight;
      it.card = card; it.top = top; it.h = card.offsetHeight;
    }
    return prevBottom;
  };
  const bottom = Math.max(place('L'), place('R'), D.headH + D.h) + 36;
  svg.setAttribute('width', W); svg.setAttribute('height', bottom);
  svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#e8590c"/></marker></defs>';
  for (const it of items) {
    const r = it.a.rect, x = D.ML + r.x - 4, y = D.headH + r.y - 4, w = r.w + 8, h = r.h + 8;
    const hl = document.createElement('div'); hl.className = 'hl';
    Object.assign(hl.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); body.appendChild(hl);
    const badge = document.createElement('div'); badge.className = 'num'; badge.textContent = String(it.i + 1);
    Object.assign(badge.style, { left: x - 12 + 'px', top: y - 12 + 'px' }); body.appendChild(badge);
    const ax = it.side === 'L' ? 26 + D.cardW : D.ML + D.w + 24, ay = it.top + it.h / 2;
    const tx = Math.min(Math.max(ax, x), x + w), ty = Math.min(Math.max(ay, y), y + h);
    const dx = (tx - ax) * 0.5;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${ax},${ay} C${ax + dx},${ay} ${tx - dx},${ty} ${tx},${ty}`);
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#e8590c'); p.setAttribute('stroke-width', '3'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('marker-end', 'url(#ah)');
    const halo = p.cloneNode(); halo.setAttribute('stroke', '#ffffff'); halo.setAttribute('stroke-width', '7'); halo.removeAttribute('marker-end'); halo.setAttribute('opacity', '.85');
    svg.appendChild(halo); svg.appendChild(p);
  }
  return { w: W, h: Math.ceil(bottom) };
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 2200, height: 1700, webPreferences: { sandbox: false, contextIsolation: false, webSecurity: false } });
  try {
    for (const s of spec) {
      const have = s.scenario === 'static' ? fs.existsSync(path.join(root, s.image)) : fs.existsSync(path.join(rawDir, `${s.id}.png`));
      if (have) await renderOne(win, s);
    }
  } catch (e) { console.error('ANNOTATE FAILED', e); app.exit(1); return; }
  app.exit(0);
});
