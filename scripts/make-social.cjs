// Makes docs/social-preview.png (the picture shown when the repository is shared) from a real screenshot.
//   xvfb-run electron --no-sandbox scripts/make-social.cjs      (after scripts/shoot-all.sh, which makes docs/raw/dashboard.png)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
app.disableHardwareAcceleration();
const root = path.join(__dirname, '..');
const assets = path.join(root, 'dist', 'renderer', 'assets');
const font = (re) => fs.readdirSync(assets).find((f) => re.test(f));
const head = font(/^bricolage-grotesque-latin-wght-normal.*\.woff2$/), body = font(/^figtree-latin-wght-normal.*\.woff2$/);
const url = (p) => 'file://' + p.split(path.sep).join('/');
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:H;src:url(${url(path.join(assets, head))});font-weight:200 800}
@font-face{font-family:B;src:url(${url(path.join(assets, body))});font-weight:300 900}
*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;background:#0b262b;color:#fff;font-family:B,sans-serif;position:relative;overflow:hidden}
.ic{position:absolute;left:72px;top:70px;width:72px;height:72px;border-radius:18px}
h1{position:absolute;left:72px;top:180px;margin:0;font:700 84px/1 H,sans-serif;letter-spacing:-1px}
p{position:absolute;left:72px;top:290px;width:560px;margin:0;font-size:30px;line-height:1.35;color:#b8d2d0}
.chips{position:absolute;left:72px;bottom:62px;display:flex;gap:12px;flex-wrap:wrap;width:600px}
.chips span{background:#16393e;border-radius:999px;padding:12px 22px;font-size:22px;color:#d8e8e6}
.shot{position:absolute;left:690px;top:84px;width:940px;border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.45)}
</style>
<img class="ic" src="${url(path.join(root, 'build', 'icon.png'))}">
<h1>Ariadne</h1>
<p>Free, offline letter of instruction and family emergency guide: who to call, where everything is.</p>
<div class="chips"><span>Offline</span><span>Open source</span><span>9 languages</span><span>Family key cards</span><span>Crypto-aware</span></div>
<img class="shot" src="${url(path.join(root, 'docs', 'raw', 'dashboard.png'))}">`;
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 640, useContentSize: true, webPreferences: { webSecurity: false } });
  fs.writeFileSync(path.join(root, 'docs', 'raw', 'social.html'), html);
  await win.loadFile(path.join(root, 'docs', 'raw', 'social.html'));
  await new Promise((r) => setTimeout(r, 600));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1280, height: 640 });
  fs.writeFileSync(path.join(root, 'docs', 'social-preview.png'), img.toPNG());
  console.log('social preview written', img.getSize());
  app.exit(0);
});
