// Renders the demo vault to a PDF with the same code the app uses (for the README and for checking the layout).
import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildGuideHtml } from '../src/main/pdf-html';
import { htmlToPdf } from '../src/main/pdf';
import { createT } from '../src/shared/i18n';
import { SECTION_IDS } from '../src/shared/schema';

app.disableHardwareAcceleration();
app.on('window-all-closed', () => undefined);
console.log("starting"); void app.whenReady().then(async () => {
  try {
  const [src, out] = process.argv.slice(-2);
  const file = JSON.parse(readFileSync(src!, 'utf8'));
  const pdf = await htmlToPdf(buildGuideHtml(file.vault, [...SECTION_IDS], createT((process.env.PDF_LANG as 'en') || 'en')), 'A4', `Handover guide - ${file.vault.ownerName}`);
  writeFileSync(out!, pdf);
  console.log('pdf bytes', pdf.length);
  app.exit(0);
  } catch (e) { console.error('PDF FAILED', e); app.exit(1); }
});
