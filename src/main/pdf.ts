import { BrowserWindow } from 'electron';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { esc } from './pdf-html';

const MAX_DATA_URL = 1_800_000;

/** Renders HTML in a hidden, script-free window and returns PDF bytes. */
export async function htmlToPdf(html: string, paperSize: 'A4' | 'Letter', footerLabel: string): Promise<Buffer> {
  // The guide is encrypted on disk, so it is rendered from memory (a data: address) instead of a temporary file.
  // Only a very large guide falls back to a private temporary file that is deleted straight away.
  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  const useFile = dataUrl.length > MAX_DATA_URL;
  const dir = useFile ? await mkdtemp(join(tmpdir(), 'ariadne-pdf-')) : null;
  const file = dir ? join(dir, 'guide.html') : null;
  if (file) await writeFile(file, html, { encoding: 'utf8', mode: 0o600 });
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, webSecurity: true, devTools: false },
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    if (file) await win.loadFile(file);
    else await win.loadURL(dataUrl);
    return await win.webContents.printToPDF({
      pageSize: paperSize,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font-size:8px;color:#5b6778;text-align:center;font-family:Arial,sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span> &nbsp;&nbsp;|&nbsp;&nbsp; ${esc(footerLabel)}</div>`,
      margins: { top: 0.6, bottom: 0.75, left: 0.65, right: 0.65 },
    });
  } finally {
    win.destroy();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
