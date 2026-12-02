// Writes the screenshot gallery section of the README from scripts/shots-spec.cjs, so the numbered
// explanations under every image are always exactly the same as the arrows inside it.
const fs = require('node:fs');
const spec = require('./shots-spec.cjs');
const byId = Object.fromEntries(spec.map((s) => [s.id, s]));
const GROUPS = [
  ['1. First start: welcome, name and optional passphrase', ['welcome-1-intro', 'welcome-2-setup', 'welcome-3-protect']],
  ['2. Overview, dates and reminders', ['dashboard', 'dashboard-coming-up', 'review-reminder']],
  ['3. The seven sections', ['section-contacts', 'section-documents', 'section-belongings', 'section-accounts', 'section-devices', 'section-bills', 'section-wishes']],
  ['4. The editor and guide mode', ['entry-editor', 'entry-editor-dates', 'entry-editor-account', 'guide-mode']],
  ['5. Digital legacy: the official doors', ['legacy-list', 'legacy-filled']],
  ['6. The printed guide, calendar and backups', ['export', 'export-dates', 'pdf-cover', 'pdf-first-steps', 'pdf-page', 'pdf-legacy']],
  ['7. Settings, family key cards and automatic copies', ['settings', 'settings-access', 'family-keys-dialog', 'key-cards-made', 'key-cards-pdf', 'settings-copies']],
  ['8. Locking and opening the guide', ['locked', 'locked-cards']],
  ['9. Languages and small windows', ['rtl-arabic', 'compact-menu']],
  ['10. Updates: from your own server, inside the app, with a 10 day grace period', ['update-box', 'update-reminder', 'update-installing', 'update-ready', 'update-gate']],
];
let md = '';
for (const [group, ids] of GROUPS) {
  md += `### ${group}\n\n`;
  for (const id of ids) {
    const s = byId[id];
    if (!s) continue;
    md += `#### ${s.title.en}\n\n![${s.title.en}: ${s.annots.map((a) => a.en.split('.')[0]).slice(0, 3).join('; ')}](docs/images/${id}.png)\n\n_${s.sub.en}_\n\n`;
    s.annots.forEach((a, i) => { md += `${i + 1}. ${a.en}\n`; });
    md += '\n';
  }
}
const readme = fs.readFileSync('README.md', 'utf8');
const out = readme.replace(/<!-- gallery:start -->[\s\S]*<!-- gallery:end -->/, `<!-- gallery:start -->\n\n${md}<!-- gallery:end -->`);
fs.writeFileSync('README.md', out);
console.log('gallery written', md.length, 'chars');
