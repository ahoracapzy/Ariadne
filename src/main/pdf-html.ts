import { HOMEPAGE_URL } from '../shared/config';
import { LEGACY_TOOLS } from '../shared/legacy';
import type { T } from '../shared/i18n';
import { SECTIONS, entryTitle, fieldLabel, optionLabel, sortedEntries, type SectionDef } from '../shared/sections';
import { SECTION_IDS, type Entry, type Vault } from '../shared/schema';

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function formatDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return new Date(iso).toDateString();
  }
}

function entryHtml(t: T, def: SectionDef, e: Entry): string {
  const rows = def.fields
    .filter((f) => f.key !== def.titleKey)
    .map((f) => {
      const raw = (e.values[f.key] ?? '').trim();
      return { label: fieldLabel(t, def.id, f.key), value: f.type === 'select' && raw ? optionLabel(t, raw) : raw };
    })
    .filter((r) => r.value);
  const body = rows.length
    ? `<dl>${rows.map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.value).replace(/\n/g, '<br>')}</dd>`).join('')}</dl>`
    : `<p class="muted">${esc(t('pdf.noDetails'))}</p>`;
  return `<article class="entry"><h3>${esc(entryTitle(t, def, e))}</h3>${body}</article>`;
}

/** The people marked "Call first" (or, failing that, the first two people), for the cover page. */
function firstCalls(vault: Vault): Entry[] {
  const people = sortedEntries('contacts', vault.sections.contacts).filter((p) => (p.values.name ?? '').trim());
  const first = people.filter((p) => p.values.priority === 'Call first');
  return (first.length ? first : people).slice(0, 3);
}

/** How the family gets into the digital copy, plus how the passphrase was shared. Shown on the cover. */
function accessBox(vault: Vault, t: T): string {
  const a = vault.access;
  const rows = [
    a?.where?.trim() ? `<li><strong>${esc(t('pdf.ac.where'))}</strong> ${esc(a.where.trim())}</li>` : '',
    a?.keeper?.trim() ? `<li><strong>${esc(t('pdf.ac.keeper'))}</strong> ${esc(a.keeper.trim())}</li>` : '',
    a?.helper?.trim() ? `<li><strong>${esc(t('pdf.ac.helper'))}</strong> ${esc(a.helper.trim())}</li>` : '',
    vault.familyKeys ? `<li>${esc(t('pdf.ac.cards', { k: vault.familyKeys.needed, n: vault.familyKeys.total }))}</li>` : '',
  ].filter(Boolean);
  if (rows.length === 0) return '';
  return `<div class="how access"><h2>${esc(t('pdf.ac.title'))}</h2><ul>${rows.join('')}</ul><p class="muted">${esc(t('pdf.ac.app', { url: HOMEPAGE_URL }))}</p></div>`;
}

/** Calm, ordered first steps for the person reading the guide after something has happened. */
function firstStepsPage(t: T): string {
  const steps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<li>${esc(t(`pdf.fs.${n}`))}</li>`).join('');
  return `<section class="steps"><h2>${esc(t('pdf.fs.title'))}</h2><p class="lead">${esc(t('pdf.fs.lead'))}</p><ol>${steps}</ol></section>`;
}

/** The platform legacy tools the person has switched on, so the family knows whom to ask and where the key is. */
function legacySection(vault: Vault, t: T): string {
  const items = LEGACY_TOOLS.filter((id) => {
    const l = vault.legacy?.[id];
    return l && (l.done || l.who?.trim() || l.where?.trim());
  });
  if (items.length === 0) return '';
  const cards = items
    .map((id) => {
      const l = vault.legacy![id]!;
      const rows = [
        [t('pdf.lg.status'), l.done ? t('pdf.lg.on') : t('pdf.lg.off')],
        [t('lg.who'), l.who?.trim() ?? ''],
        [t('lg.where'), l.where?.trim() ?? ''],
      ].filter((r) => r[1]);
      return `<article class="entry"><h3>${esc(t(`lg.${id}.t`))}</h3><dl>${rows.map((r) => `<dt>${esc(r[0]!)}</dt><dd>${esc(r[1]!)}</dd>`).join('')}</dl></article>`;
    })
    .join('');
  return `<section class="sec"><h2>${esc(t('pdf.lg.title'))}</h2><p class="lead">${esc(t('pdf.lg.lead'))}</p>${cards}</section>`;
}

export function buildGuideHtml(vault: Vault, sectionIds: string[], t: T, now = new Date()): string {
  const chosen = SECTION_IDS.filter((id) => sectionIds.includes(id) && vault.sections[id].length > 0);
  const owner = vault.ownerName.trim();
  const rtl = t.dir === 'rtl';
  const toc = chosen.map((id) => `<li><span>${esc(t(`s.${id}.t`))}</span><span class="n">${vault.sections[id].length}</span></li>`).join('');
  const sections = chosen
    .map((id) => {
      const def = SECTIONS[id];
      return `<section class="sec"><h2>${esc(t(`s.${id}.t`))}</h2><p class="lead">${esc(t(`s.${id}.m`))}</p>${sortedEntries(id, vault.sections[id]).map((e) => entryHtml(t, def, e)).join('')}</section>`;
    })
    .join('');
  const calls = chosen.includes('contacts') || vault.sections.contacts.length ? firstCalls(vault) : [];
  const firstBox = calls.length
    ? `<div class="first"><h2>${esc(t('pdf.first'))}</h2><ul>${calls.map((p) => `<li><strong>${esc((p.values.name ?? '').trim())}</strong><span>${esc([p.values.relationship ? optionLabel(t, p.values.relationship) : '', p.values.phone ?? ''].filter(Boolean).join(' - '))}</span></li>`).join('')}</ul></div>`
    : '';

  return `<!doctype html>
<html lang="${t.lang}" dir="${t.dir}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(t('pdf.title'))}${owner ? ` - ${esc(owner)}` : ''}</title>
<style>
  :root { --ink:#16243a; --muted:#5b6778; --line:#d5dbe3; --tint:#eef2f5; --accent:#1c6f68; }
  * { box-sizing: border-box; }
  body { margin:0; color:var(--ink); font: 10.5pt/1.5 "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, "Noto Sans", sans-serif; }
  .cover { min-height: 235mm; display:flex; flex-direction:column; justify-content:space-between; page-break-after: always; }
  .cover h1 { font-size: 34pt; line-height:1.1; margin: 10mm 0 3mm; letter-spacing:-0.5pt; }
  .cover .for { font-size: 15pt; color: var(--accent); margin:0 0 6mm; }
  .cover .meta { color: var(--muted); margin: 0; }
  .first { margin: 10mm 0 0; padding: 4mm 5mm; background: var(--tint); border-radius: 2mm; }
  .first h2 { font-size: 12pt; margin: 0 0 2mm; }
  .first ul { list-style:none; margin:0; padding:0; }
  .first li { display:flex; justify-content:space-between; gap: 6mm; padding: 1.2mm 0; border-bottom: .5pt solid var(--line); }
  .first li:last-child { border-bottom: 0; }
  .first li span { color: var(--muted); direction: ltr; unicode-bidi: plaintext; }
  .how { border-inline-start: 3pt solid var(--accent); padding: 2mm 5mm; margin: 5mm 0 0; }
  .how h2 { font-size: 12pt; margin: 0 0 2mm; }
  .how ol { margin: 0; padding-inline-start: 5mm; }
  .how li { margin: 1mm 0; }
  .access { font-size: 10pt; }
  .access ul { margin: 0 0 1.5mm; padding-inline-start: 5mm; }
  .access .muted { margin: 0; }
  .steps { page-break-after: always; }
  .steps h2 { font-size: 17pt; margin: 0 0 1mm; padding-bottom: 2mm; border-bottom: 1.5pt solid var(--ink); }
  .steps ol { margin: 0; padding-inline-start: 6mm; }
  .steps li { margin: 0 0 3mm; }
  .toc { list-style:none; padding:0; margin: 5mm 0 0; columns: 2; column-gap: 10mm; }
  .toc li { break-inside: avoid; display:flex; justify-content:space-between; border-bottom: .5pt solid var(--line); padding: 1.1mm 0; }
  .toc .n { color: var(--muted); }
  .notice { font-size: 9pt; color: var(--muted); border-top: .5pt solid var(--line); padding-top: 3mm; }
  .sec { margin-bottom: 8mm; }
  .sec h2, .lead { break-after: avoid; }
  .sec h2 { font-size: 17pt; margin: 0 0 1mm; padding-bottom: 2mm; border-bottom: 1.5pt solid var(--ink); }
  .lead { color: var(--muted); margin: 2mm 0 5mm; }
  .entry { break-inside: avoid; border: .5pt solid var(--line); border-radius: 2mm; padding: 3mm 4mm; margin: 0 0 3.5mm; }
  .entry h3 { font-size: 12pt; margin: 0 0 2mm; }
  dl { margin: 0; display:grid; grid-template-columns: 42mm 1fr; gap: 1.2mm 4mm; }
  dt { color: var(--muted); font-size: 9pt; padding-top: .3mm; }
  dd { margin: 0; }
  .muted { color: var(--muted); margin:0; }
</style></head>
<body>
<section class="cover">
  <div>
    <h1>${esc(t('pdf.title'))}</h1>
    <p class="for">${owner ? esc(t('pdf.by', { name: owner })) : esc(t('pdf.family'))}</p>
    <p class="meta">${esc(t('pdf.updated', { d: formatDate(vault.updatedAt, t.lang) }))} &nbsp;|&nbsp; ${esc(t('pdf.printed', { d: formatDate(now.toISOString(), t.lang) }))}</p>
    ${firstBox}
    <div class="how"><h2>${esc(t('pdf.how'))}</h2><ol>
      <li>${esc(t('pdf.h1'))}</li>
      <li>${esc(t('pdf.h2'))}</li>
      <li>${esc(t('pdf.h3'))}</li>
    </ol></div>
    ${accessBox(vault, t)}
    ${chosen.length ? `<ul class="toc">${toc}</ul>` : ''}
  </div>
  <p class="notice">${esc(t('pdf.notice'))}</p>
</section>
${firstStepsPage(t)}
${sections || `<p class="muted">${esc(t('pdf.none'))}</p>`}
${legacySection(vault, t)}
</body></html>`;
}
