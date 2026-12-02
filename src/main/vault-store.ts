import { constants } from 'node:fs';
import { chmod, copyFile, mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import type { VaultState } from '../shared/api';
import { FILE_FORMAT, vaultSchema, type Vault } from '../shared/schema';
import { decryptText, deriveKey, encryptText, newKdf, parseContainer, type Kdf } from './crypto';

export const MIN_PASSPHRASE = 10;
const MAX_FILE_BYTES = 60 * 1024 * 1024;

type Res<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; retryAfterMs?: number };
const fail = (error: string, retryAfterMs?: number): { ok: false; error: string; retryAfterMs?: number } => ({ ok: false, error, retryAfterMs });

/**
 * Owns the vault on disk. The plaintext vault and the derived key only ever live in this
 * process's memory; the renderer receives the data but never the key.
 */
export class VaultStore {
  private vault: Vault | null = null;
  private key: Buffer | null = null;
  private kdf: Kdf | null = null;
  private encrypted = false;
  private exists = false;
  private failures = 0;
  private lockedUntil = 0;

  constructor(
    private readonly dir: string,
    private readonly clock: () => number = Date.now,
  ) {}

  get path(): string {
    return join(this.dir, 'vault.json');
  }

  async init(): Promise<void> {
    this.vault = null;
    this.key = null;
    this.kdf = null;
    let text: string;
    try {
      const st = await stat(this.path);
      if (st.size > MAX_FILE_BYTES) throw new Error('The vault file is unexpectedly large.');
      text = await readFile(this.path, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        this.exists = false;
        this.encrypted = false;
        return;
      }
      throw e;
    }
    this.exists = true;
    const parsed = parseContainer(text);
    if (parsed.kind === 'encrypted') {
      this.encrypted = true;
      this.kdf = parsed.file.kdf;
    } else {
      this.encrypted = false;
      const v = vaultSchema.safeParse(parsed.file.vault);
      if (!v.success) throw new Error('The vault file is damaged.');
      this.vault = v.data;
    }
  }

  state(): VaultState {
    if (!this.exists) return { phase: 'none' };
    if (this.encrypted && !this.key) return { phase: 'locked', retryAfterMs: Math.max(0, this.lockedUntil - this.clock()) };
    return { phase: 'ready', encrypted: this.encrypted };
  }

  get isReady(): boolean {
    return this.exists && this.vault !== null && (!this.encrypted || this.key !== null);
  }

  load(): Res<Vault> {
    return this.isReady && this.vault ? { ok: true, data: this.vault } : fail('The vault is locked.');
  }

  private async serialize(vault: Vault): Promise<string> {
    if (this.encrypted) {
      if (!this.key || !this.kdf) throw new Error('The vault is locked.');
      return JSON.stringify(encryptText(JSON.stringify(vault), this.key, this.kdf));
    }
    return JSON.stringify({ format: FILE_FORMAT, version: 1, encrypted: false, vault });
  }

  /** Write to a temporary file, flush it, keep one backup of the previous file, then swap. */
  private async writeAtomic(target: string, text: string, keepBackup: boolean): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const tmp = `${target}.tmp`;
    const handle = await open(tmp, 'w', 0o600);
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (keepBackup) {
      try {
        await copyFile(target, `${target}.bak`, constants.COPYFILE_FICLONE);
      } catch {
        /* no previous file yet */
      }
    }
    await rename(tmp, target);
  }

  private async persist(vault: Vault): Promise<void> {
    await this.writeAtomic(this.path, await this.serialize(vault), true);
    this.exists = true;
  }

  async create(vault: Vault, passphrase: string | null): Promise<Res> {
    const v = vaultSchema.safeParse(vault);
    if (!v.success) return fail('The data is not valid.');
    if (this.exists) return fail('A vault already exists.');
    if (passphrase !== null) {
      if (passphrase.length < MIN_PASSPHRASE) return fail(`Use at least ${MIN_PASSPHRASE} characters.`);
      this.kdf = newKdf();
      this.key = await deriveKey(passphrase, this.kdf);
      this.encrypted = true;
    } else {
      this.encrypted = false;
    }
    this.vault = v.data;
    await this.persist(v.data);
    return { ok: true };
  }

  async unlock(passphrase: string): Promise<Res> {
    if (!this.encrypted) return { ok: true };
    if (this.key && this.vault) return { ok: true };
    const wait = this.lockedUntil - this.clock();
    if (wait > 0) return fail('Too many attempts. Please wait.', wait);
    try {
      // Always read the sealed file from disk, so unlocking can never succeed without the passphrase.
      const parsed = parseContainer(await readFile(this.path, 'utf8'));
      if (parsed.kind !== 'encrypted') throw new Error('not encrypted');
      const key = await deriveKey(passphrase, parsed.file.kdf);
      const v = vaultSchema.safeParse(JSON.parse(decryptText(parsed.file, key)));
      if (!v.success) throw new Error('damaged');
      this.key = key;
      this.kdf = parsed.file.kdf;
      this.vault = v.data;
      this.failures = 0;
      this.lockedUntil = 0;
      return { ok: true };
    } catch {
      this.failures++;
      const delay = this.failures >= 3 ? Math.min(1000 * 2 ** (this.failures - 3), 30_000) : 0;
      this.lockedUntil = this.clock() + delay;
      return fail('That passphrase did not work.', delay);
    }
  }

  lock(): void {
    if (!this.encrypted) return;
    this.key?.fill(0);
    this.key = null;
    this.vault = null;
  }

  async save(vault: Vault): Promise<Res> {
    if (!this.isReady) return fail('The vault is locked.');
    const v = vaultSchema.safeParse(vault);
    if (!v.success) return fail('The data is not valid.');
    this.vault = v.data;
    await this.persist(v.data);
    return { ok: true };
  }

  async setPassphrase(passphrase: string): Promise<Res> {
    if (!this.isReady || !this.vault) return fail('The vault is locked.');
    if (passphrase.length < MIN_PASSPHRASE) return fail(`Use at least ${MIN_PASSPHRASE} characters.`);
    const kdf = newKdf();
    const key = await deriveKey(passphrase, kdf);
    this.key?.fill(0);
    this.kdf = kdf;
    this.key = key;
    this.encrypted = true;
    await this.persist(this.vault);
    return { ok: true };
  }

  async removePassphrase(current: string): Promise<Res> {
    if (!this.isReady || !this.vault) return fail('The vault is locked.');
    if (!this.encrypted || !this.kdf || !this.key) return { ok: true };
    const probe = await deriveKey(current, this.kdf);
    if (probe.length !== this.key.length || !timingSafeEqual(probe, this.key)) return fail('That passphrase did not work.');
    this.key.fill(0);
    this.key = null;
    this.kdf = null;
    this.encrypted = false;
    await this.persist(this.vault);
    return { ok: true };
  }

  /** Copies the file exactly as it is on disk (encrypted stays encrypted). Works without unlocking. */
  async copyRawTo(target: string): Promise<Res> {
    try {
      await mkdir(dirname(target), { recursive: true });
      await copyFile(this.path, target);
      await chmod(target, 0o600).catch(() => undefined);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'none' : (e as Error).message };
    }
  }

  /** True when `passphrase` is the one protecting the open guide. */
  async verifyPassphrase(passphrase: string): Promise<boolean> {
    if (!this.isReady || !this.encrypted || !this.kdf || !this.key) return false;
    const probe = await deriveKey(passphrase, this.kdf);
    return probe.length === this.key.length && timingSafeEqual(probe, this.key);
  }

  /** Writes the current vault, in its current protection (encrypted or not), to `target`. */
  async exportBackup(target: string): Promise<Res<{ encrypted: boolean }>> {
    if (!this.isReady || !this.vault) return fail('The vault is locked.');
    await this.writeAtomic(target, await this.serialize(this.vault), false);
    return { ok: true, data: { encrypted: this.encrypted } };
  }

  async importFrom(path: string, passphrase?: string): Promise<Res<{ needsPassphrase?: boolean; vault?: Vault }>> {
    if (!this.isReady) return fail('The vault is locked.');
    const st = await stat(path);
    if (st.size > MAX_FILE_BYTES) return fail('That file is too large.');
    let parsed: ReturnType<typeof parseContainer>;
    try {
      parsed = parseContainer(await readFile(path, 'utf8'));
    } catch (e) {
      return fail((e as Error).message);
    }
    let imported: Vault;
    let importedKey: Buffer | null = null;
    if (parsed.kind === 'encrypted') {
      if (!passphrase) return { ok: true, data: { needsPassphrase: true } };
      try {
        importedKey = await deriveKey(passphrase, parsed.file.kdf);
        const v = vaultSchema.safeParse(JSON.parse(decryptText(parsed.file, importedKey)));
        if (!v.success) return fail('The backup is damaged.');
        imported = v.data;
      } catch {
        return fail('That passphrase did not work.');
      }
    } else {
      const v = vaultSchema.safeParse(parsed.file.vault);
      if (!v.success) return fail('The backup is damaged.');
      imported = v.data;
    }
    // Never silently turn an encrypted backup into a plain file on this computer.
    if (parsed.kind === 'encrypted' && !this.encrypted && importedKey) {
      this.key = importedKey;
      this.kdf = parsed.file.kdf;
      this.encrypted = true;
    }
    this.vault = imported;
    await this.persist(imported);
    return { ok: true, data: { vault: imported } };
  }

  async wipe(): Promise<Res> {
    this.key?.fill(0);
    this.key = null;
    this.vault = null;
    this.kdf = null;
    this.encrypted = false;
    this.exists = false;
    this.failures = 0;
    this.lockedUntil = 0;
    for (const f of [this.path, `${this.path}.bak`, `${this.path}.tmp`]) await rm(f, { force: true });
    return { ok: true };
  }
}
