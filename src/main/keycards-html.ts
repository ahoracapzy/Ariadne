import type { T } from '../shared/i18n';
import { esc, formatDate } from './pdf-html';

/** Printable cards for the family keys. One card per block; two or three fit on a page. */
export function buildKeyCardsHtml(opts: { owner: string; codes: string[]; needed: number; t: T; now?: Date }): string {
  const { owner, codes, needed, t } = opts;
  const now = opts.now ?? new Date();
  const total = codes.length;
  const cards = codes
    .map(
      (code, i) => `<article class="card">
  <header><span class="k">${esc(t('kc.card', { i: i + 1, n: total }))}</span><span class="who">${esc(owner ? t('kc.for', { name: owner }) : '')}</span></header>
  <p class="code" dir="ltr">${esc(code)}</p>
  <p class="need">${esc(t('kc.need', { k: needed, n: total }))}</p>
  <p class="how">${esc(t('kc.how', { k: needed }))}</p>
  <p class="keep">${esc(t('kc.keep'))}</p>
</article>`,
    )
    .join('');
  return `<!doctype html>
<html lang="${t.lang}" dir="${t.dir}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(t('kc.title'))}</title>
<style>
  * { box-sizing: border-box; }
  body { margin:0; color:#16243a; font: 10.5pt/1.45 "Segoe UI", system-ui, -apple-system, Arial, "Noto Sans", sans-serif; }
  h1 { font-size: 20pt; margin: 0 0 2mm; }
  .intro { color:#5b6778; margin: 0 0 7mm; }
  .card { break-inside: avoid; border: 1.2pt dashed #7b8696; border-radius: 3mm; padding: 5mm 6mm; margin: 0 0 6mm; }
  .card header { display:flex; justify-content: space-between; gap: 6mm; margin-bottom: 3mm; }
  .k { font-weight: 700; font-size: 13pt; color:#1c6f68; }
  .who { color:#5b6778; }
  .code { font: 700 14pt/1.5 "Consolas", "Courier New", monospace; letter-spacing: .5pt; word-break: break-all; background:#eef2f5; padding: 3mm 4mm; border-radius: 2mm; margin: 0 0 3mm; }
  .need { font-weight: 600; margin: 0 0 1.5mm; }
  .how, .keep { margin: 0 0 1.5mm; color:#3b4656; font-size: 9.5pt; }
</style></head><body>
<h1>${esc(t('kc.title'))}</h1>
<p class="intro">${esc(t('kc.intro', { d: formatDate(now.toISOString(), t.lang) }))}</p>
${cards}
</body></html>`;
}
