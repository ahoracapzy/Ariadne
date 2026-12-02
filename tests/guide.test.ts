import { describe, expect, it } from 'vitest';
import { buildKeyCardsHtml } from '../src/main/keycards-html';
import { buildGuideHtml, esc } from '../src/main/pdf-html';
import { makeCards } from '../src/main/shamir';
import { createT } from '../src/shared/i18n';
import { emptyVault } from '../src/shared/schema';
import { SECTION_LIST } from '../src/shared/sections';

const ids = SECTION_LIST.map((s) => s.id);

describe('the printed guide', () => {
  it('opens with how to open the digital copy, then calm first steps', () => {
    const v = emptyVault('Ada <b>Lovelace</b>');
    v.access = { where: 'USB stick in the desk drawer', keeper: 'Sealed envelope with my lawyer', helper: '' };
    v.familyKeys = { createdAt: new Date().toISOString(), needed: 3, total: 5 };
    const html = buildGuideHtml(v, ids, createT('en'));
    expect(html).toContain('To open the digital copy');
    expect(html).toContain('USB stick in the desk drawer');
    expect(html).toContain('Sealed envelope with my lawyer');
    expect(html).toContain('Any 3 of them open the guide');
    expect(html).toContain('If you are reading this because something has happened');
    expect(html).toContain('Do not close email or phone accounts yet');
    expect(html.indexOf('To open the digital copy')).toBeLessThan(html.indexOf('If you are reading this'));
    expect(html).not.toContain('<b>Lovelace</b>'); // everything typed by the person is escaped
    expect(html).not.toMatch(/<script/i);
  });

  it('lists only the legacy tools that were set up, with who and where', () => {
    const v = emptyVault('A');
    expect(buildGuideHtml(v, ids, createT('en'))).not.toContain('Digital legacy settings');
    v.legacy = { apple: { done: true, who: 'Anna', where: 'Printed, in the safe' }, google: { done: false } };
    const html = buildGuideHtml(v, ids, createT('en'));
    expect(html).toContain('Digital legacy settings');
    expect(html).toContain('Apple: Legacy Contact');
    expect(html).toContain('Anna');
    expect(html).toContain('Printed, in the safe');
    expect(html).not.toContain('Google: Inactive Account Manager');
  });

  it('works in every language, including right-to-left ones', () => {
    for (const lang of ['es', 'fr', 'de', 'pt', 'ru', 'tr', 'ar', 'zh'] as const) {
      const html = buildGuideHtml(emptyVault('A'), ids, createT(lang));
      expect(html).toContain(esc(createT(lang)('pdf.fs.title')));
      expect(html).not.toMatch(/\{[a-z]+\}/); // no placeholder was left unfilled
    }
    expect(buildGuideHtml(emptyVault('A'), ids, createT('ar'))).toContain('dir="rtl"');
  });
});

describe('the key cards', () => {
  it('print each code with the instructions, and nothing that runs', () => {
    const { codes } = makeCards('a long passphrase', 3, 5);
    const html = buildKeyCardsHtml({ owner: 'Ada', codes, needed: 3, t: createT('en'), now: new Date('2026-11-25T10:00:00Z') });
    for (const c of codes) expect(html).toContain(c);
    expect(html).toContain('Card 1 of 5');
    expect(html).toContain('Any 3 of the 5 cards open the guide');
    expect(html).toContain('Use family key cards');
    expect(html).not.toContain('a long passphrase');
    expect(html).not.toMatch(/<script/i);
  });
});
