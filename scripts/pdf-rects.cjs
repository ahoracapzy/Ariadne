// Finds where things are on the PDF pages (using the text positions inside the PDF) so the screenshot arrows land
// exactly on them:  node scripts/pdf-rects.cjs docs/raw/sample.pdf docs/raw/cards.pdf  ->  docs/raw/pdfrects.json
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');

const [guide, cards] = process.argv.slice(2);
const K = 96 / 72; // PDF points -> CSS pixels (the pictures are made at 192 dpi and shown at 2x)

function lines(file, page) {
  const xml = execFileSync('pdftotext', ['-bbox-layout', '-f', String(page), '-l', String(page), file, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const out = [];
  for (const m of xml.matchAll(/<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([\s\S]*?)<\/line>/g)) {
    const text = [...m[5].matchAll(/<word[^>]*>([^<]*)<\/word>/g)].map((w) => w[1]).join(' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    out.push({ text, x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4] });
  }
  return out;
}

/** Union of the lines from the first one matching `from` to the first one at or after it matching `to`. */
function span(ls, from, to, pad = 4) {
  const i = ls.findIndex((l) => from.test(l.text));
  if (i < 0) throw new Error('not found on the page: ' + from);
  const j = ls.findIndex((l, k) => k >= i && to.test(l.text));
  if (j < 0) throw new Error('end not found on the page: ' + to);
  const sel = ls.slice(i, j + 1);
  const x0 = Math.min(...sel.map((l) => l.x0)) - pad, y0 = Math.min(...sel.map((l) => l.y0)) - pad;
  const x1 = Math.max(...sel.map((l) => l.x1)) + pad, y1 = Math.max(...sel.map((l) => l.y1)) + pad;
  return { x: Math.round(x0 * K), y: Math.round(y0 * K), w: Math.round((x1 - x0) * K), h: Math.round((y1 - y0) * K) };
}
const R = (s, a, b, pad) => span(s, a, b, pad);
const out = {};

const cover = lines(guide, 1);
out['pdf-cover'] = [
  R(cover, /^Handover guide$/, /^Prepared by/, 6),
  R(cover, /^Call these people first/, /Partner/, 14),
  R(cover, /^How to use this guide/, /^there\./, 12),
  R(cover, /^To open the digital copy/, /restore the backup/, 12),
  R(cover, /^Who to call/, /^Accounts & assets/, 4),
  R(cover, /^This guide is a personal list/, /valuable things/, 4),
  R(cover, /\d \/ \d/, /\d \/ \d/, 4),
];
const steps = lines(guide, 2);
out['pdf-first-steps'] = [
  R(steps, /^If you are reading this/, /^you\.$/, 6),
  R(steps, /^1\. Call the people/, /^1\. Call the people/, 4),
  R(steps, /^5\. Do not close/, /everything else\.$/, 4),
  R(steps, /^6\. Do not delete/, /accountant listed here first\.$/, 4),
];
const sec = lines(guide, 3);
out['pdf-page'] = [
  R(sec, /^Who to call$/, /^The people who should hear first/, 6),
  R(sec, /^Jordan Morgan$/, /^What should they do or/, 10),
  R(sec, /^When to call/, /^When to call/, 4),
];
const total = Number(execFileSync('pdfinfo', [guide], { encoding: 'utf8' }).match(/Pages:\s+(\d+)/)[1]);
const leg = lines(guide, total);
out['pdf-legacy'] = [
  R(leg, /^Digital legacy settings/, /described\./, 8),
  R(leg, /^Apple: Legacy Contact/, /Printed access key/, 10),
];
if (cards) {
  const c = lines(cards, 1);
  out['key-cards-pdf'] = [
    R(c, /^Card 1 of 5/, /^For the guide of|^Card 1 of 5/, 8),
    (() => { // the code may wrap onto a second line
      const i = c.findIndex((l) => /^[0-9A-Z]{5}-/.test(l.text));
      const two = c[i + 1] && /^[0-9A-Z-]+$/.test(c[i + 1].text) ? 2 : 1;
      return span(c.slice(i, i + two), /./, /./, 8);
    })(),
    R(c, /^Any 3 of the 5 cards/, /^Any 3 of the 5 cards/, 5),
    R(c, /^To open it:/, /^Keep this card on paper|online\.$/, 5),
  ];
}
out._pages = { guide: total };
fs.writeFileSync('docs/raw/pdfrects.json', JSON.stringify(out, null, 1));
console.log('rects written for', Object.keys(out).join(', '));
