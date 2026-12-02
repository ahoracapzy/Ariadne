import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decryptText, deriveKey, encryptText, newKdf, parseContainer } from '../src/main/crypto';
import { buildReviewCalendar } from '../src/main/ics';
import { buildGuideHtml } from '../src/main/pdf-html';
import { verifyManifest } from '../src/main/signature';
import { Updater } from '../src/main/updater';
import { VaultStore } from '../src/main/vault-store';
import { emptyVault, newId, vaultSchema } from '../src/shared/schema';
import { evaluate, needsReview } from '../src/shared/score';
import { detectSecrets } from '../src/shared/secrets';
import { applyTemplate } from '../src/shared/sections';
import { createT } from '../src/shared/i18n';
import { compareVersions, evaluateUpdate, type ManifestPayload } from '../src/shared/update';

const tmp = () => mkdtemp(join(tmpdir(), 'ariadne-test-'));

describe('crypto', () => {
  it('round-trips and rejects tampering or a wrong key', async () => {
    const kdf = newKdf();
    const key = await deriveKey('correct horse battery staple', kdf);
    const file = encryptText('{"hello":"world"}', key, kdf);
    expect(decryptText(file, key)).toBe('{"hello":"world"}');
    const wrong = await deriveKey('wrong passphrase!!', kdf);
    expect(() => decryptText(file, wrong)).toThrow();
    const bad = { ...file, data: Buffer.from('x' + Buffer.from(file.data, 'base64').toString('binary').slice(1), 'binary').toString('base64') };
    expect(() => decryptText(bad, key)).toThrow();
    const swapped = { ...file, kdf: { ...file.kdf, N: 16384 } };
    expect(() => decryptText(swapped, key)).toThrow();
  });
  it('refuses absurd KDF settings in a file', () => {
    const f = { format: 'zimo-handover-vault', version: 1, encrypted: true, kdf: { name: 'scrypt', N: 2 ** 30, r: 8, p: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==' }, cipher: 'aes-256-gcm', iv: 'AAAAAAAAAAAAAAAA', tag: 'AAAAAAAAAAAAAAAAAAAAAA==', data: '' };
    expect(() => parseContainer(JSON.stringify(f))).toThrow();
  });
});

describe('vault store', () => {
  it('creates, saves, locks, unlocks and backs up', async () => {
    const dir = await tmp();
    const s = new VaultStore(dir);
    await s.init();
    expect(s.state().phase).toBe('none');
    const v = applyTemplate(emptyVault('Ada'), 'single', createT('en'));
    expect((await s.create(v, 'a long passphrase')).ok).toBe(true);
    expect(JSON.parse(await readFile(s.path, 'utf8')).encrypted).toBe(true);
    expect(await readFile(s.path, 'utf8')).not.toContain('Ada');
    s.lock();
    expect(s.state().phase).toBe('locked');
    expect((await s.unlock('nope nope nope')).ok).toBe(false);
    expect((await s.unlock('a long passphrase')).ok).toBe(true);
    const loaded = s.load();
    expect(loaded.ok && loaded.data?.ownerName).toBe('Ada');
    const changed = { ...v, ownerName: 'Ada L' };
    expect((await s.save(changed)).ok).toBe(true);
    const s2 = new VaultStore(dir);
    await s2.init();
    expect(s2.state().phase).toBe('locked');
    expect((await s2.unlock('a long passphrase')).ok).toBe(true);
    const l2 = s2.load();
    expect(l2.ok && l2.data?.ownerName).toBe('Ada L');
  });
  it('slows down repeated wrong guesses', async () => {
    const dir = await tmp();
    let now = 1000;
    const s = new VaultStore(dir, () => now);
    await s.init();
    await s.create(emptyVault('x'), 'a long passphrase');
    s.lock();
    for (let i = 0; i < 3; i++) await s.unlock('bad bad bad bad');
    const r = await s.unlock('a long passphrase');
    expect(r.ok).toBe(false);
    now += 60_000;
    expect((await s.unlock('a long passphrase')).ok).toBe(true);
  });
  it('removes and sets passphrases, rejects short ones, imports backups', async () => {
    const dir = await tmp();
    const s = new VaultStore(dir);
    await s.init();
    expect((await s.create(emptyVault('x'), 'short')).ok).toBe(false);
    expect((await s.create(emptyVault('x'), null)).ok).toBe(true);
    expect((await s.setPassphrase('another long one')).ok).toBe(true);
    expect((await s.removePassphrase('wrong wrong wrong')).ok).toBe(false);
    const backup = join(dir, 'b.zhv');
    expect((await s.exportBackup(backup)).ok).toBe(true);
    expect((await s.removePassphrase('another long one')).ok).toBe(true);
    expect(JSON.parse(await readFile(s.path, 'utf8')).encrypted).toBe(false);
    const need = await s.importFrom(backup);
    expect(need.ok && need.data?.needsPassphrase).toBe(true);
    const done = await s.importFrom(backup, 'another long one');
    expect(done.ok && done.data?.vault?.ownerName).toBe('x');
    expect(JSON.parse(await readFile(s.path, 'utf8')).encrypted).toBe(true);
  });
  it('rejects invalid data and non-vault files', async () => {
    const dir = await tmp();
    const s = new VaultStore(dir);
    await s.init();
    await s.create(emptyVault('x'), null);
    expect((await s.save({ nope: 1 } as never)).ok).toBe(false);
    const junk = join(dir, 'junk.json');
    await writeFile(junk, '{"a":1}');
    expect((await s.importFrom(junk)).ok).toBe(false);
  });
});

describe('secret detector', () => {
  it('flags recovery phrases, keys, cards and written passwords', () => {
    const seed = 'abandon ability able about above absent absorb abstract absurd abuse access accident';
    expect(detectSecrets(seed)[0]?.kind).toBe('recovery-phrase');
    expect(detectSecrets('0x' + 'a1'.repeat(32))[0]?.kind).toBe('private-key');
    expect(detectSecrets('card 4111 1111 1111 1111')[0]?.kind).toBe('card-number');
    expect(detectSecrets('my password is hunter2!')[0]?.kind).toBe('password');
  });
  it('leaves ordinary location notes alone', () => {
    expect(detectSecrets('Password manager; its master password is in the home safe')).toHaveLength(0);
    expect(detectSecrets('PIN is stored in the sealed envelope in the safe')).toHaveLength(0);
    expect(detectSecrets('Grey folder in the second drawer of the desk, next to the lamp')).toHaveLength(0);
  });
});

describe('readiness score', () => {
  it('counts only entries that say where things are', () => {
    const v = emptyVault('Ada');
    const t = applyTemplate(v, 'single', createT('en'));
    const base = evaluate(t).percent;
    const contacts: Array<{ id: string; updatedAt: string; values: Record<string, string> }> = [{ id: newId(), updatedAt: '', values: { name: 'Sam', phone: '1' } }, { id: newId(), updatedAt: '', values: { name: 'Lee', email: 'a@b.c' } }];
    const filled = { ...t, sections: { ...t.sections, contacts } };
    expect(evaluate(filled).percent).toBeGreaterThan(base);
  });
  it('asks for a review after 90 days', () => {
    const v = emptyVault('x', new Date('2026-01-01'));
    expect(needsReview(v, new Date('2026-02-01'))).toBe(false);
    expect(needsReview(v, new Date('2026-04-15'))).toBe(true);
  });
  it('produces a schema-valid vault', () => {
    expect(vaultSchema.safeParse(applyTemplate(emptyVault('x'), 'crypto', createT('en'))).success).toBe(true);
  });
});

const payload = (over: Partial<ManifestPayload> = {}): ManifestPayload => ({
  schema: 1, seq: 10, published_at: '2026-11-01T00:00:00Z', latest_version: '1.1.0', min_version: '1.1.0',
  notice_days: 2, enforce_after_days: 10, title: 'Version 1.1.0', notes: ['Fixes'], download_url: 'https://example.org/dl', ...over,
});

describe('update rules', () => {
  it('compares versions', () => {
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  });
  it('counts the 10 days from the first time the update was seen, not from the day it was published', () => {
    const seen = '2026-12-01T09:00:00Z'; // published long ago, but this computer first opened the app on 1 December
    const day0 = evaluateUpdate(payload(), '1.0.0', new Date('2026-12-01T09:05:00Z'), seen, null);
    expect(day0).toMatchObject({ level: 'available', promptDue: true, daysUntilEnforce: 10 });
    expect(evaluateUpdate(payload(), '1.0.0', new Date('2026-12-10T08:00:00Z'), seen, null).level).toBe('available');
    expect(evaluateUpdate(payload(), '1.0.0', new Date('2026-12-11T09:00:00Z'), seen, null)).toMatchObject({ level: 'required', promptDue: false });
    // the same notice for a computer that has seen it for a long time
    expect(evaluateUpdate(payload(), '1.0.0', new Date('2026-12-30'), '2026-11-02T00:00:00Z', null).level).toBe('required');
  });
  it('opens the reminder box every other day, at most once per day', () => {
    const seen = '2026-12-01T09:00:00Z';
    const due = (now: string, last: string | null) => evaluateUpdate(payload(), '1.0.0', new Date(now), seen, last).promptDue;
    expect(due('2026-12-01T09:05:00Z', null)).toBe(true); // first open
    expect(due('2026-12-01T18:00:00Z', '2026-12-01T09:05:00Z')).toBe(false);
    expect(due('2026-12-02T09:00:00Z', '2026-12-01T09:05:00Z')).toBe(false); // the next day: not yet
    expect(due('2026-12-03T09:00:00Z', '2026-12-01T09:05:00Z')).toBe(true); // two days later
    expect(due('2026-12-09T09:00:00Z', '2026-12-07T09:00:00Z')).toBe(true);
    expect(due('2026-12-11T09:00:00Z', '2026-12-09T09:00:00Z')).toBe(false); // grace over: the gate takes over
  });
  it('an optional update never nags and never blocks', () => {
    const s = evaluateUpdate(payload({ min_version: '0.0.1' }), '1.0.0', new Date('2027-06-01'), '2026-12-01T09:00:00Z', null);
    expect(s).toMatchObject({ level: 'available', promptDue: false, enforceAt: null });
  });
  it('does nothing for current versions or unsafe links', () => {
    expect(evaluateUpdate(payload(), '1.1.0', new Date('2026-12-30')).level).toBe('none');
    expect(evaluateUpdate(payload({ download_url: 'http://x.org' }), '1.0.0', new Date('2026-12-30')).level).toBe('none');
  });
  it('does not force users below only latest when min_version allows them', () => {
    expect(evaluateUpdate(payload({ min_version: '1.0.0' }), '1.0.0', new Date('2027-03-01'), '2026-12-01T00:00:00Z').level).toBe('available');
  });
});

function signed(p: ManifestPayload, privateKey: KeyObject): string {
  const str = JSON.stringify(p);
  return JSON.stringify({ alg: 'ed25519', payload: str, signature: sign(null, Buffer.from(str), privateKey).toString('base64') });
}

describe('signed update notice', () => {
  const pair = generateKeyPairSync('ed25519');
  const pem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const other = generateKeyPairSync('ed25519');

  it('accepts a good signature and rejects forgeries', () => {
    expect(verifyManifest(signed(payload(), pair.privateKey), pem).latest_version).toBe('1.1.0');
    expect(() => verifyManifest(signed(payload(), other.privateKey), pem)).toThrow(/signature/);
    const tampered = JSON.parse(signed(payload(), pair.privateKey));
    tampered.payload = tampered.payload.replace('example.org', 'evil.example');
    expect(() => verifyManifest(JSON.stringify(tampered), pem)).toThrow(/signature/);
  });

  it('starts the 10 days at the first check, keeps enforcing offline, rejects replays and survives a tampered cache', async () => {
    const dir = await tmp();
    let body = signed(payload({ seq: 5 }), pair.privateKey);
    let now = new Date('2026-12-03T00:00:00Z'); // the notice was published on 1 November, long before
    const mk = (fetch: () => Promise<string>) => new Updater({ dir, version: '1.0.0', urls: ['https://updates.ariadne.test/u.json'], publicKeyPem: pem, fetchText: fetch, now: () => now });
    const u = mk(async () => body);
    const first = await u.check();
    expect(first.level).toBe('available'); // published long ago, yet a full grace period still starts today
    expect(first.promptDue).toBe(true);
    expect(first.daysUntilEnforce).toBe(10);
    await u.ackPrompt();
    expect(u.status().promptDue).toBe(false);
    body = signed(payload({ seq: 4, latest_version: '9.9.9' }), pair.privateKey);
    const replay = await u.check();
    expect(replay.latestVersion).toBe('1.1.0');
    expect(replay.lastError).toMatch(/older/);
    now = new Date('2026-12-05T00:00:00Z');
    expect(u.status().promptDue).toBe(true); // two days later
    now = new Date('2026-12-14T00:00:00Z'); // 11 days after the first sighting, with no network
    const offline = mk(async () => { throw new Error('offline'); });
    await offline.load();
    expect(offline.status().level).toBe('required');
    expect(offline.restricted).toBe(true);
    // a newer notice does not restart the clock
    body = signed(payload({ seq: 6, latest_version: '1.2.0' }), pair.privateKey);
    const again = mk(async () => body);
    await again.load();
    expect((await again.check()).level).toBe('required');
    // installed: the clock is forgotten
    const updated = new Updater({ dir, version: '1.2.0', urls: ['https://updates.ariadne.test/u.json'], publicKeyPem: pem, fetchText: async () => body, now: () => now });
    await updated.load();
    expect(updated.status().level).toBe('none');
    const state = JSON.parse(await readFile(join(dir, 'update-state.json'), 'utf8'));
    expect(state.pendingSince).toBeNull();
    await writeFile(join(dir, 'update-state.json'), JSON.stringify({ raw: signed(payload({ latest_version: '0.0.1' }), other.privateKey), highestSeq: 1, lastCheckedAt: null }));
    const bad = mk(async () => '');
    await bad.load();
    expect(bad.status().level).toBe('none');
  });

  it('stays off until a real URL is configured', async () => {
    const u = new Updater({ dir: await tmp(), version: '1.0.0', urls: ['https://updates.example.com/x.json'], publicKeyPem: pem, fetchText: async () => { throw new Error('should not fetch'); } });
    expect((await u.check()).configured).toBe(false);
  });
});

describe('exports', () => {
  it('escapes everything in the printable guide', () => {
    const v = applyTemplate(emptyVault('<script>alert(1)</script>'), 'blank', createT('en'));
    v.sections.documents.push({ id: 'a', updatedAt: '', values: { document: 'Passport <img src=x onerror=1>', location: 'Drawer & "box"' } });
    const html = buildGuideHtml(v, ['documents'], createT('en'));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('not a will');
    expect(buildGuideHtml(v, ['documents'], createT('ar'))).toContain('dir="rtl"');
  });
  it('writes a repeating three-month calendar event with CRLF lines', () => {
    const ics = buildReviewCalendar(createT('en'), new Date('2026-11-08T12:00:00Z'));
    expect(ics).toContain('RRULE:FREQ=MONTHLY;INTERVAL=3');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270208');
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { LANG_CODES } from '../src/shared/i18n';
import { catalogs } from '../src/shared/locales';

describe('translations', () => {
  const en = catalogs.en;
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const lang of LANG_CODES.filter((l) => l !== 'en')) {
    it(`${lang} has every key, no extras, and the same placeholders`, () => {
      const cat = catalogs[lang];
      const missing = Object.keys(en).filter((k) => !(k in cat));
      const extra = Object.keys(cat).filter((k) => !(k in en));
      const bad = Object.keys(en).filter((k) => k in cat && vars(en[k]!) !== vars(cat[k]!));
      expect({ missing, extra, bad }).toEqual({ missing: [], extra: [], bad: [] });
    });
  }
  it('every key used in the source exists in English', () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) && files.push(`${d}/${e.name}`)));
    walk('src/renderer');
    const used = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) used.add(m[1]!);
    expect([...used].filter((k) => !(k in en))).toEqual([]);
  });
  it('section texts exist for every section and field', async () => {
    const { SECTION_LIST, fieldLabel } = await import('../src/shared/sections');
    const t = createT('en');
    for (const s of SECTION_LIST) {
      for (const suffix of ['t', 'm', 'q', 'x', 'i', 'et', 'eb']) expect(t.has(`s.${s.id}.${suffix}`)).toBe(true);
      for (const f of s.fields) expect(fieldLabel(t, s.id, f.key)).not.toMatch(/^f\./);
    }
  });
});
