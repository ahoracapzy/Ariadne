// Renders build/icon.png (1024x1024) from the product mark. electron-builder derives .ico/.icns from it.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.disableHardwareAcceleration();
app.on('window-all-closed', () => undefined);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 32 32"><rect width="32" height="32" rx="7.2" fill="#0e5d61"/><path d="M8 22V10l5 2.2L19 10l5 2.2V24l-5-2.2L13 24z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><circle cx="19" cy="15.5" r="2.4" fill="#c0892c"/></svg>`;
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1024, height: 1024, useContentSize: true, transparent: true, frame: false });
  await win.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;background:transparent">${svg}</body>`));
  await new Promise((r) => setTimeout(r, 300));
  fs.mkdirSync('build', { recursive: true });
  fs.writeFileSync('build/icon.png', (await win.webContents.capturePage()).toPNG());
  console.log('icon written');
  app.exit(0);
});
