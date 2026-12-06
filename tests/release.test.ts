import { generateKeyPairSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { verifyManifest } from '../src/main/signature';
import { APP_ID, APP_NAME, GITHUB_OWNER, GITHUB_REPO, UPDATE_SERVER, UPDATE_URLS, isUpdateConfigured } from '../src/shared/config';
import { evaluateUpdate } from '../src/shared/update';

describe('release set-up', () => {
  it('electron-builder publishes to the same repository the app checks', async () => {
    const yml = await readFile('electron-builder.yml', 'utf8');
    expect(yml).toMatch(new RegExp(`owner: ${GITHUB_OWNER}\\b`));
    expect(yml).toMatch(new RegExp(`repo: ${GITHUB_REPO}\\b`));
    expect(yml).toContain(`appId: ${APP_ID}`);
    expect(yml).toContain(`productName: ${APP_NAME}`);
    expect(yml).toMatch(/target: \[dmg, zip\]/); // macOS can only update itself from the zip
    const pkg = JSON.parse(await readFile('package.json', 'utf8'));
    expect(pkg.repository.url).toContain(`${GITHUB_OWNER}/${GITHUB_REPO}`);
    expect(pkg.productName).toBe(APP_NAME);
  });

  it('checks the newest GitHub release for the signed notice, over HTTPS', () => {
    expect(UPDATE_URLS[0]).toBe(`${UPDATE_SERVER}update.json`); // your own server first
    expect(UPDATE_URLS[1]).toBe(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/update.json`); // GitHub as the fallback
    expect(UPDATE_SERVER.startsWith('https://') && UPDATE_SERVER.endsWith('/')).toBe(true);
    expect(isUpdateConfigured(UPDATE_URLS)).toBe(true);
  });

  it('never publishes by accident, and the changelog covers this version', async () => {
    const pkg = JSON.parse(await readFile('package.json', 'utf8'));
    for (const k of ['dist', 'dist:win', 'dist:mac', 'dist:linux']) expect(pkg.scripts[k]).toContain('--publish never');
    expect(await readFile('CHANGELOG.md', 'utf8')).toContain(`## ${pkg.version}`);
  });

  it('the signing tool makes a required update by default, with a 10 day grace counted from the first sighting', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-sign-'));
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const keyFile = join(dir, 'private.pem');
    await writeFile(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    const out = join(dir, 'update.json');
    execFileSync('node', ['tools/sign-update.mjs', '--key', keyFile, '--out', out, '--version', '9.0.0', '--note', 'Hello', '--no-key-check'], { stdio: 'pipe' });
    const payload = verifyManifest(await readFile(out, 'utf8'), pem);
    expect(payload).toMatchObject({ latest_version: '9.0.0', min_version: '9.0.0', enforce_after_days: 10, notice_days: 2 });
    expect(payload.download_url).toBe(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`);
    const seen = '2026-12-01T09:00:00Z';
    expect(evaluateUpdate(payload, '1.0.0', new Date('2026-12-10T09:00:00Z'), seen).level).toBe('available');
    expect(evaluateUpdate(payload, '1.0.0', new Date('2026-12-11T09:00:00Z'), seen).level).toBe('required');
    const optional = join(dir, 'optional.json');
    execFileSync('node', ['tools/sign-update.mjs', '--key', keyFile, '--out', optional, '--version', '9.0.0', '--optional', '--no-key-check'], { stdio: 'pipe' });
    const op = verifyManifest(await readFile(optional, 'utf8'), pem);
    expect(evaluateUpdate(op, '1.0.0', new Date('2027-12-11T09:00:00Z'), seen).level).toBe('available'); // optional: never blocks
  });
});

describe('signing with installer hashes and your own server', () => {
  it('hashes the installers, names the server, and the app accepts the result', async () => {
    const { createHash } = await import('node:crypto');
    const { mkdir } = await import('node:fs/promises');
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-sign2-'));
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const keyFile = join(dir, 'private.pem');
    await writeFile(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    const rel = join(dir, 'release');
    await mkdir(rel);
    await writeFile(join(rel, 'Ariadne-Setup-9.0.0.exe'), 'INSTALLER BYTES');
    await writeFile(join(rel, 'Ariadne-9.0.0-portable.exe'), 'portable is never updated in place');
    await writeFile(join(rel, 'latest.yml'), 'not an installer');
    const out = join(dir, 'update.json');
    execFileSync('node', ['tools/sign-update.mjs', '--key', keyFile, '--out', out, '--version', '9.0.0', '--release-dir', rel, '--feed', 'https://updates.mysite.com/ariadne/', '--no-key-check'], { stdio: 'pipe' });
    const payload = verifyManifest(await readFile(out, 'utf8'), publicKey.export({ type: 'spki', format: 'pem' }).toString());
    expect(payload.files).toEqual([{ name: 'Ariadne-Setup-9.0.0.exe', sha512: createHash('sha512').update('INSTALLER BYTES').digest('base64') }]);
    const s = evaluateUpdate(payload, '1.0.0', new Date());
    expect(s.feedUrl).toBe('https://updates.mysite.com/ariadne/');
    expect(s.installerHashes).toHaveLength(1);
  });

  it('refuses a server address that is not https', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-sign3-'));
    const { privateKey } = generateKeyPairSync('ed25519');
    const keyFile = join(dir, 'private.pem');
    await writeFile(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    expect(() => execFileSync('node', ['tools/sign-update.mjs', '--key', keyFile, '--out', join(dir, 'u.json'), '--version', '9.0.0', '--no-files', '--no-key-check', '--feed', 'http://updates.mysite.com/ariadne/'], { stdio: 'pipe' })).toThrow();
  });

  it('the app itself ignores a feed address that is not https', () => {
    const payload = { schema: 1 as const, seq: 1, published_at: new Date().toISOString(), latest_version: '2.0.0', notice_days: 7, enforce_after_days: 20, title: 't', notes: [], download_url: 'https://x.example.org/d', feed_url: 'http://evil.example.org/' };
    expect(evaluateUpdate(payload, '1.0.0', new Date()).feedUrl).toBeNull();
  });
});

describe('the signing key check', () => {
  it('refuses a private key that does not belong to the public key inside the app', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-key-'));
    const { privateKey } = generateKeyPairSync('ed25519');
    const keyFile = join(dir, 'private.pem');
    await writeFile(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }));
    let message = '';
    try {
      execFileSync('node', ['tools/sign-update.mjs', '--key', keyFile, '--out', join(dir, 'u.json'), '--version', '9.0.0', '--no-files'], { stdio: 'pipe' });
    } catch (e) {
      message = String((e as { stderr?: Buffer }).stderr ?? '');
    }
    expect(message).toMatch(/does not match the public key inside the app/);
  });
});

describe('the signing-key safety check before building', () => {
  const run = async (home: string, key: string | null) => {
    const dir = await mkdtemp(join(tmpdir(), 'ariadne-chk-'));
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const cfg = join(dir, 'config.ts');
    const builtIn = (key === 'other' ? generateKeyPairSync('ed25519').publicKey : publicKey).export({ type: 'spki', format: 'pem' }).toString().trim();
    await writeFile(cfg, `export const UPDATE_PUBLIC_KEY_PEM = \`${builtIn}\`;`);
    if (key) {
      const { mkdir } = await import('node:fs/promises');
      await mkdir(join(home, '.ariadne-keys'), { recursive: true });
      await writeFile(join(home, '.ariadne-keys', 'update-private.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }));
    }
    try {
      execFileSync('node', ['tools/check-key.mjs', '--config', cfg], { stdio: 'pipe', env: { ...process.env, HOME: home, USERPROFILE: home, ARIADNE_SKIP_KEY_CHECK: '' } });
      return { ok: true, err: '' };
    } catch (e) {
      return { ok: false, err: String((e as { stderr?: Buffer }).stderr ?? '') };
    }
  };

  it('lets you build when the matching private key is on this computer', async () => {
    expect((await run(await mkdtemp(join(tmpdir(), 'ariadne-home-')), 'mine')).ok).toBe(true);
  });
  it('stops you when there is no private key at all', async () => {
    const r = await run(await mkdtemp(join(tmpdir(), 'ariadne-home-')), null);
    expect(r.ok).toBe(false);
    expect(r.err).toMatch(/no private signing key/);
  });
  it('stops you when the private key belongs to a different public key', async () => {
    const r = await run(await mkdtemp(join(tmpdir(), 'ariadne-home-')), 'other');
    expect(r.ok).toBe(false);
    expect(r.err).toMatch(/does NOT belong/);
  });
  it('is wired in front of every dist command', async () => {
    const pkg = JSON.parse(await readFile('package.json', 'utf8'));
    for (const k of ['dist', 'dist:win', 'dist:mac', 'dist:linux']) expect(pkg.scripts[k]).toMatch(/^node tools\/check-key\.mjs && /);
  });
});

describe.skipIf(process.platform === 'win32')('publishing to your own server from the GitHub release', () => {
  const setup = async (installer: string) => {
    const { mkdir, copyFile } = await import('node:fs/promises');
    const { createHash } = await import('node:crypto');
    const root = await mkdtemp(join(tmpdir(), 'ariadne-pub-'));
    for (const d of ['gh', 'server', 'proj/src/shared', 'proj/tools', 'proj/release']) await mkdir(join(root, d), { recursive: true });
    await copyFile('tools/publish-vps.sh', join(root, 'proj/tools/publish-vps.sh'));
    await copyFile('src/shared/config.ts', join(root, 'proj/src/shared/config.ts'));
    const good = Buffer.from('REAL INSTALLER BYTES '.repeat(1000));
    await writeFile(join(root, 'gh/Ariadne-Setup-1.0.0.exe'), installer === 'good' ? good : Buffer.concat([good, Buffer.from('EVIL')]));
    await writeFile(join(root, 'proj/release/latest.yml'), 'version: 1.0.0');
    const payload = JSON.stringify({ schema: 1, latest_version: '1.0.0', files: [{ name: 'Ariadne-Setup-1.0.0.exe', sha512: createHash('sha512').update(good).digest('base64') }] });
    await writeFile(join(root, 'proj/update.json'), JSON.stringify({ alg: 'ed25519', payload, signature: 'x' }));
    const run = () => execFileSync('bash', ['tools/publish-vps.sh', '--from-github', 'local', join(root, 'server')], { cwd: join(root, 'proj'), stdio: 'pipe', env: { ...process.env, ARIADNE_TEST_LOCAL: '1', ARIADNE_DOWNLOAD_BASE: `file://${join(root, 'gh')}` } });
    return { root, run };
  };

  it('the server takes the installer from GitHub, checks it against the signed fingerprint and then publishes update.json', async () => {
    const { readdir } = await import('node:fs/promises');
    const { root, run } = await setup('good');
    run();
    expect((await readdir(join(root, 'server'))).sort()).toEqual(['Ariadne-Setup-1.0.0.exe', 'latest.yml', 'update.json']);
  });

  it('a swapped installer is refused, removed, and update.json is NOT published', async () => {
    const { readdir } = await import('node:fs/promises');
    const { root, run } = await setup('evil');
    expect(run).toThrow();
    const left = await readdir(join(root, 'server'));
    expect(left).not.toContain('update.json');
    expect(left).not.toContain('Ariadne-Setup-1.0.0.exe');
  });
});
