import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AutoBackup, checkWritableDir, KEEP_DAYS } from '../src/main/auto-backup';
import { buildDatesCalendar } from '../src/main/ics';
import { CardsError, combinePoints, decodeCard, makeCards, passphraseFromCodes, splitSecret } from '../src/main/shamir';
import { VaultStore } from '../src/main/vault-store';
import { comingUp, daysUntil, datedItems, isValidDate } from '../src/shared/dates';
import { emptyVault, newId, vaultSchema } from '../src/shared/schema';

const tmp = () => mkdtemp(join(tmpdir(), 'ariadne-feat-'));

describe('dates', () => {
  it('validates dates and counts days from the local calendar day', () => {
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
    expect(isValidDate('2028-02-29')).toBe(true);
    const now = new Date(2026, 10, 24, 23, 30); // late evening, local time
    expect(daysUntil('2026-11-24', now)).toBe(0);
    expect(daysUntil('2026-11-25', now)).toBe(1);
    expect(daysUntil('2026-11-20', now)).toBe(-4);
  });

  it('lists what is coming up: soon and just passed, not far away or long gone', () => {
    const v = emptyVault('A');
    const at = (key: string, date: string, name: string) => ({ id: newId(), updatedAt: '', values: { [key === 'expires' ? 'document' : 'name']: name, [key]: date } });
    v.sections.documents = [at('expires', '2026-12-10', 'Passport'), at('expires', '2030-01-01', 'Far'), at('expires', '2026-10-01', 'Old')];
    v.sections.bills = [at('due', '2026-11-20', 'Rent'), { id: newId(), updatedAt: '', values: { name: 'No date' } }, at('due', 'not-a-date', 'Broken')];
    const now = new Date(2026, 10, 24, 12);
    expect(datedItems(v, now).map((i) => i.entry.values.document ?? i.entry.values.name)).toEqual(['Old', 'Rent', 'Passport', 'Far']);
    expect(comingUp(v, now).map((i) => i.date)).toEqual(['2026-11-20', '2026-12-10']);
    expect(vaultSchema.safeParse(v).success).toBe(true);
  });

  it('writes one all-day event per date with a two-week reminder', () => {
    const ics = buildDatesCalendar([{ title: 'Passport: Expires, soon; ok', date: '2027-03-09' }], new Date('2026-11-24T10:00:00Z'));
    expect(ics).toContain('DTSTART;VALUE=DATE:20270309');
    expect(ics).toContain('DTEND;VALUE=DATE:20270310');
    expect(ics).toContain('TRIGGER:-P14D');
    expect(ics).toContain('SUMMARY:Passport: Expires\\, soon\\; ok');
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});

describe('family key cards (Shamir)', () => {
  const pass = 'correct horse battery staple — ünï 密码';

  it('any 3 of 5 cards rebuild the passphrase; 2 do not', () => {
    const { codes } = makeCards(pass, 3, 5);
    expect(codes).toHaveLength(5);
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) expect(passphraseFromCodes([codes[a]!, codes[b]!, codes[c]!])).toBe(pass);
    expect(() => passphraseFromCodes([codes[0]!, codes[1]!])).toThrow(CardsError);
    try {
      passphraseFromCodes([codes[0]!, codes[1]!]);
    } catch (e) {
      expect((e as CardsError).code).toBe('few');
      expect((e as CardsError).needed).toBe(3);
      expect((e as CardsError).have).toBe(2);
    }
  });

  it('two cards alone reveal nothing about the secret (a different secret fits them just as well)', () => {
    const secret = Buffer.from('hunter2hunter2');
    const [a, b] = splitSecret(secret, 3, 5);
    // For every possible third card there is a consistent secret, so two cards cannot pin it down.
    const forged = combinePoints([a!, b!, { x: 3, y: new Uint8Array(secret.length) }]);
    expect(Buffer.from(forged).equals(secret)).toBe(false);
  });

  it('forgives case, spaces, O/0 and I/L/1 when typing, and catches typos and mixed-up sets', () => {
    const { codes } = makeCards(pass, 2, 3);
    const sloppy = codes[0]!.toLowerCase().replace(/-/g, ' ');
    expect(decodeCard(sloppy).x).toBe(1);
    expect(passphraseFromCodes([sloppy, codes[2]!])).toBe(pass);
    const flip = (s: string) => s.slice(0, 7) + (s[7] === 'A' ? 'B' : 'A') + s.slice(8);
    expect(() => passphraseFromCodes([flip(codes[0]!), codes[1]!])).toThrowError(expect.objectContaining({ code: 'typo' }));
    const other = makeCards(pass, 2, 3).codes;
    expect(() => passphraseFromCodes([codes[0]!, other[1]!])).toThrowError(expect.objectContaining({ code: 'mixed' }));
    expect(() => passphraseFromCodes([codes[0]!, codes[0]!])).toThrowError(expect.objectContaining({ code: 'few' }));
  });

  it('the rebuilt passphrase unlocks a real encrypted guide', async () => {
    const dir = await tmp();
    const s = new VaultStore(dir);
    await s.init();
    expect((await s.create(emptyVault('Ada'), pass)).ok).toBe(true);
    s.lock();
    const { codes } = makeCards(pass, 3, 4);
    const rebuilt = passphraseFromCodes([codes[3]!, codes[0]!, codes[2]!]);
    expect((await s.unlock(rebuilt)).ok).toBe(true);
  });
});

describe('automatic copies', () => {
  it('copies the guide as it is, keeps one copy per day, and removes old ones', async () => {
    const dir = await tmp();
    const store = new VaultStore(join(dir, 'data'));
    await store.init();
    await store.create(emptyVault('Ada'), 'a long passphrase');
    const target = join(dir, 'usb');
    let day = 1;
    const b = new AutoBackup(() => target, (p) => store.exportBackup(p), 0, () => `2026-11-${String(day).padStart(2, '0')}`);
    for (day = 1; day <= KEEP_DAYS + 3; day++) expect((await b.copyNow()).ok).toBe(true);
    const files = (await readdir(target)).sort();
    expect(files).toContain('Ariadne backup.ariadne');
    expect(files.filter((f) => /\d{4}-\d{2}-\d{2}/.test(f))).toHaveLength(KEEP_DAYS);
    expect(files).not.toContain('Ariadne backup 2026-11-01.ariadne');
    expect(files.some((f) => f.endsWith('.tmp'))).toBe(false);
    const copy = JSON.parse(await readFile(join(target, 'Ariadne backup.ariadne'), 'utf8'));
    expect(copy.encrypted).toBe(true);
    expect(JSON.stringify(copy)).not.toContain('Ada');
    const st = await b.status();
    expect(st.lastAt).not.toBeNull();
    expect(st.lastError).toBeNull();
  });

  it('does nothing without a folder, and reports a folder that cannot be written', async () => {
    const dir = await tmp();
    const store = new VaultStore(dir);
    await store.init();
    await store.create(emptyVault('x'), null);
    const none = new AutoBackup(() => undefined, (p) => store.exportBackup(p), 0);
    expect((await none.copyNow()).ok).toBe(false);
    await writeFile(join(dir, 'a-file'), 'x');
    const bad = new AutoBackup(() => join(dir, 'a-file', 'sub'), (p) => store.exportBackup(p), 0);
    expect((await bad.copyNow()).ok).toBe(false);
    expect((await bad.status()).lastError).not.toBeNull();
    expect(await checkWritableDir(join(dir, 'a-file', 'sub'))).not.toBeNull();
    await mkdir(join(dir, 'ok'));
    expect(await checkWritableDir(join(dir, 'ok'))).toBeNull();
    expect(await checkWritableDir('relative/path')).not.toBeNull();
  });
});
