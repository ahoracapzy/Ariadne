import { createCipheriv, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveKey, newKdf } from '../src/main/crypto';
import { migrateLegacyData } from '../src/main/migrate';
import { VaultStore } from '../src/main/vault-store';
import { emptyVault, FILE_FORMAT } from '../src/shared/schema';

const tmp = () => mkdtemp(join(tmpdir(), 'ariadne-compat-'));

/** Writes a file exactly the way the app did before it was renamed. */
async function writeLegacyEncrypted(path: string, passphrase: string, ownerName: string): Promise<void> {
  const kdf = newKdf();
  const key = await deriveKey(passphrase, kdf);
  const iv = randomBytes(12);
  const aad = Buffer.from(JSON.stringify({ format: 'zimo-handover-vault', version: 1, encrypted: true, kdf, cipher: 'aes-256-gcm' }), 'utf8');
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(aad);
  const data = Buffer.concat([c.update(JSON.stringify(emptyVault(ownerName)), 'utf8'), c.final()]);
  const file = { format: 'zimo-handover-vault', version: 1, encrypted: true, kdf, cipher: 'aes-256-gcm', iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  await writeFile(path, JSON.stringify(file));
}

describe('files made before the rename', () => {
  it('still unlock, and are saved in the new format', async () => {
    const dir = await tmp();
    await writeLegacyEncrypted(join(dir, 'vault.json'), 'an old passphrase', 'Old Owner');
    const s = new VaultStore(dir);
    await s.init();
    expect(s.state().phase).toBe('locked');
    expect((await s.unlock('an old passphrase')).ok).toBe(true);
    const loaded = s.load();
    expect(loaded.ok && loaded.data?.ownerName).toBe('Old Owner');
    expect((await s.save({ ...emptyVault('Old Owner'), ownerName: 'New Name' })).ok).toBe(true);
    expect(JSON.parse(await readFile(join(dir, 'vault.json'), 'utf8')).format).toBe(FILE_FORMAT);
    const again = new VaultStore(dir);
    await again.init();
    expect((await again.unlock('an old passphrase')).ok).toBe(true);
    const r = again.load();
    expect(r.ok && r.data?.ownerName).toBe('New Name');
  });

  it('plain old files open too', async () => {
    const dir = await tmp();
    await writeFile(join(dir, 'vault.json'), JSON.stringify({ format: 'zimo-handover-vault', version: 1, encrypted: false, vault: emptyVault('Plain') }));
    const s = new VaultStore(dir);
    await s.init();
    const r = s.load();
    expect(r.ok && r.data?.ownerName).toBe('Plain');
  });

  it('copies the guide from the old folder once, and never overwrites a newer one', async () => {
    const root = await tmp();
    const oldDir = join(root, 'Zimo Handover');
    const newDir = join(root, 'Ariadne');
    await mkdir(oldDir, { recursive: true });
    await writeFile(join(oldDir, 'vault.json'), 'OLD-VAULT');
    await writeFile(join(oldDir, 'prefs.json'), '{"language":"tr"}');
    expect(await migrateLegacyData(newDir, [oldDir])).toBe(oldDir);
    expect(await readFile(join(newDir, 'vault.json'), 'utf8')).toBe('OLD-VAULT');
    expect(await readFile(join(oldDir, 'vault.json'), 'utf8')).toBe('OLD-VAULT');
    await writeFile(join(newDir, 'vault.json'), 'NEW-VAULT');
    expect(await migrateLegacyData(newDir, [oldDir])).toBeNull();
    expect(await readFile(join(newDir, 'vault.json'), 'utf8')).toBe('NEW-VAULT');
  });
});
