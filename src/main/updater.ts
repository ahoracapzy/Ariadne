import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isUpdateConfigured, isRealUpdateUrl } from '../shared/config';
import { blankStatus, compareVersions, evaluateUpdate, parseVersion, type ManifestPayload, type UpdateStatus } from '../shared/update';
import { verifyManifest } from './signature';

/** The server answered 404: no notice has been published yet. That is normal before the first release. */
export class NoticeNotFound extends Error {}

export interface UpdaterOptions {
  dir: string;
  version: string;
  urls: string[];
  publicKeyPem: string;
  /** Returns the body of a URL as text. Must enforce HTTPS, a timeout and a size limit. */
  fetchText: (url: string) => Promise<string>;
  now?: () => Date;
}

interface Cache {
  /** The signed notice exactly as received, so it can be verified again on every start. */
  raw: string | null;
  highestSeq: number;
  lastCheckedAt: string | null;
  /** The first moment this copy saw an update newer than itself. The grace period counts from here. */
  pendingSince: string | null;
  /** When the reminder box last opened. */
  lastPromptAt: string | null;
}

/**
 * Checks the owner's server for a signed notice. Nothing about the person is ever sent:
 * the request is a plain GET without cookies.
 */
export class Updater {
  private cache: Cache = { raw: null, highestSeq: -1, lastCheckedAt: null, pendingSince: null, lastPromptAt: null };
  private payload: ManifestPayload | null = null;
  private lastError: string | null = null;
  private readonly now: () => Date;

  constructor(private readonly o: UpdaterOptions) {
    this.now = o.now ?? (() => new Date());
  }

  private get file(): string {
    return join(this.o.dir, 'update-state.json');
  }

  async load(): Promise<void> {
    try {
      const c = JSON.parse(await readFile(this.file, 'utf8')) as Partial<Cache>;
      this.cache = {
        raw: typeof c.raw === 'string' ? c.raw : null,
        highestSeq: typeof c.highestSeq === 'number' ? c.highestSeq : -1,
        lastCheckedAt: typeof c.lastCheckedAt === 'string' ? c.lastCheckedAt : null,
        pendingSince: typeof c.pendingSince === 'string' ? c.pendingSince : null,
        lastPromptAt: typeof c.lastPromptAt === 'string' ? c.lastPromptAt : null,
      };
      if (this.cache.raw) this.payload = verifyManifest(this.cache.raw, this.o.publicKeyPem);
    } catch {
      this.payload = null; // missing or tampered cache: start clean
    }
    await this.trackPending();
  }

  /** Starts the grace period the first time an update is seen, and forgets it once the app is up to date. */
  private async trackPending(): Promise<void> {
    const behind = this.payload && parseVersion(this.payload.latest_version) && parseVersion(this.o.version) && compareVersions(this.o.version, this.payload.latest_version) < 0;
    const before = JSON.stringify([this.cache.pendingSince, this.cache.lastPromptAt]);
    if (behind) this.cache.pendingSince ??= this.now().toISOString();
    else {
      this.cache.pendingSince = null;
      this.cache.lastPromptAt = null;
    }
    if (before !== JSON.stringify([this.cache.pendingSince, this.cache.lastPromptAt])) await this.save().catch(() => undefined);
  }

  /** The reminder box was shown: do not open it again for two days. */
  async ackPrompt(): Promise<UpdateStatus> {
    this.cache.lastPromptAt = this.now().toISOString();
    await this.save().catch(() => undefined);
    return this.status();
  }

  private async save(): Promise<void> {
    await mkdir(this.o.dir, { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(this.cache), 'utf8');
    await rename(tmp, this.file);
  }

  status(): UpdateStatus {
    const configured = isUpdateConfigured(this.o.urls);
    const base = blankStatus(this.o.version, configured);
    const evaluated = this.payload ? evaluateUpdate(this.payload, this.o.version, this.now(), this.cache.pendingSince, this.cache.lastPromptAt) : {};
    return { ...base, ...evaluated, configured, lastCheckedAt: this.cache.lastCheckedAt, lastError: this.lastError };
  }

  get restricted(): boolean {
    return this.status().level === 'required';
  }

  async check(): Promise<UpdateStatus> {
    if (!isUpdateConfigured(this.o.urls)) return this.status();
    let lastErr = 'Could not reach the update server.';
    let realError = false;
    for (const url of this.o.urls.filter(isRealUpdateUrl)) {
      try {
        const text = await this.o.fetchText(url);
        const payload = verifyManifest(text, this.o.publicKeyPem);
        if (payload.seq < this.cache.highestSeq) throw new Error('The update notice is older than one already seen.');
        const published = Date.parse(payload.published_at);
        if (Number.isNaN(published) || published > this.now().getTime() + 86_400_000) throw new Error('The update notice has an invalid date.');
        this.payload = payload;
        this.cache = { ...this.cache, raw: text, highestSeq: payload.seq, lastCheckedAt: this.now().toISOString() };
        this.lastError = null;
        await this.trackPending(); // keeps the first-seen date of an update that is still waiting
        await this.save();
        return this.status();
      } catch (e) {
        if (e instanceof NoticeNotFound) continue;
        realError = true;
        lastErr = (e as Error).message;
      }
    }
    this.lastError = realError ? lastErr : null;
    this.cache.lastCheckedAt = this.now().toISOString();
    await this.save().catch(() => undefined);
    return this.status();
  }
}
