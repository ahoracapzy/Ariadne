import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Updater } from '../src/main/updater';

function signedNotice(privateKey: KeyObject, seq: number, version: string) {
  const payload = JSON.stringify({ schema: 1, seq, published_at: new Date().toISOString(), latest_version: version, notice_days: 2, enforce_after_days: 10, title: `Version ${version}`, notes: [], download_url: 'https://github.com/x/y/releases/latest' });
  return JSON.stringify({ alg: 'ed25519', payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') });
}

describe('update mirrors: your server first, GitHub as the fallback', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const mk = async (urls: string[], fetchText: (u: string) => Promise<string>) => new Updater({ dir: await mkdtemp(join(tmpdir(), 'ariadne-mir-')), version: '1.0.0', urls, publicKeyPem: pem, fetchText });

  it('skips placeholder addresses without calling them', async () => {
    const asked: string[] = [];
    const u = await mk(['https://updates.example.com/ariadne/update.json', 'https://github.com/x/y/update.json'], async (url) => {
      asked.push(url);
      return signedNotice(privateKey, 5, '1.2.0');
    });
    const s = await u.check();
    expect(asked).toEqual(['https://github.com/x/y/update.json']);
    expect(s.latestVersion).toBe('1.2.0');
    expect(s.lastError).toBeNull();
  });

  it('falls back to GitHub when your server is down', async () => {
    const u = await mk(['https://updates.mysite.com/update.json', 'https://github.com/x/y/update.json'], async (url) => {
      if (url.includes('mysite')) throw new Error('connect ECONNREFUSED');
      return signedNotice(privateKey, 5, '1.2.0');
    });
    const s = await u.check();
    expect(s.latestVersion).toBe('1.2.0');
    expect(s.lastError).toBeNull();
  });

  it('falls back when your server still serves an older notice than one already seen', async () => {
    let serverSeq = 9;
    const u = await mk(['https://updates.mysite.com/update.json', 'https://github.com/x/y/update.json'], async (url) => signedNotice(privateKey, url.includes('mysite') ? serverSeq : 20, url.includes('mysite') ? '1.1.0' : '1.3.0'));
    expect((await u.check()).latestVersion).toBe('1.1.0'); // first answer wins
    serverSeq = 3; // the server was rolled back to something old
    expect((await u.check()).latestVersion).toBe('1.3.0');
  });

  it('ignores a notice signed with anyone else\'s key, on any mirror', async () => {
    const other = generateKeyPairSync('ed25519');
    const u = await mk(['https://updates.mysite.com/update.json'], async () => signedNotice(other.privateKey, 5, '9.9.9'));
    const s = await u.check();
    expect(s.level).toBe('none');
    expect(s.lastError).toMatch(/signature/);
  });
});
