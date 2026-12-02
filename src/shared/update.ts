import { z } from 'zod';

/**
 * The update notice is a small JSON file you host yourself. It is signed with your private
 * key (Ed25519). The app only trusts it when the signature matches the public key built in.
 */
export const manifestPayloadSchema = z.object({
  schema: z.literal(1),
  /** Strictly increasing number. The app ignores any notice older than one it has already seen. */
  seq: z.number().int().min(0),
  published_at: z.string().max(40),
  latest_version: z.string().max(32),
  /** Versions below this are limited to read-only once the grace period ends. Defaults to latest_version. */
  min_version: z.string().max(32).optional(),
  /** Days the "update available" box is shown prominently after publishing. */
  notice_days: z.number().int().min(1).max(365).default(7),
  /** Days after publishing before older versions become read-only. */
  enforce_after_days: z.number().int().min(1).max(365).default(20),
  title: z.string().min(1).max(80),
  notes: z.array(z.string().min(1).max(220)).max(12),
  download_url: z.string().max(300),
  /**
   * Optional. Where the installers and latest*.yml files are hosted (your own server). When absent the app
   * uses the GitHub release. Because the notice is signed, only you can point the app somewhere else.
   */
  feed_url: z.string().max(300).optional(),
  /** Optional but recommended. SHA-512 (base64) of every installer. A downloaded file that does not match is never installed. */
  files: z.array(z.object({ name: z.string().min(1).max(160).regex(/^[A-Za-z0-9._ +()-]+$/), sha512: z.string().length(88) })).max(30).optional(),
});
export type ManifestPayload = z.infer<typeof manifestPayloadSchema>;

/** While an update is required but still in its grace period, a reminder box opens at most this often. */
export const REMIND_EVERY_DAYS = 2;

export const envelopeSchema = z.object({
  payload: z.string().max(16_000),
  signature: z.string().max(200),
  alg: z.literal('ed25519'),
});
export type Envelope = z.infer<typeof envelopeSchema>;

const SEMVER = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;

export function parseVersion(v: string): [number, number, number] | null {
  const m = SEMVER.exec(v.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Returns -1, 0 or 1. Throws on malformed input. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) throw new Error('Invalid version');
  for (let i = 0; i < 3; i++) {
    if (pa[i]! !== pb[i]!) return pa[i]! < pb[i]! ? -1 : 1;
  }
  return 0;
}

export function isSafeDownloadUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.');
  } catch {
    return false;
  }
}

export type UpdateLevel = 'none' | 'available' | 'required';

export interface UpdateStatus {
  configured: boolean;
  currentVersion: string;
  level: UpdateLevel;
  lastCheckedAt: string | null;
  lastError: string | null;
  latestVersion: string | null;
  title: string | null;
  notes: string[];
  publishedAt: string | null;
  /** True while the update box should be shown prominently. */
  showNotice: boolean;
  /** True when a reminder box should open now (a required update, in its grace period, not reminded in the last 2 days). */
  promptDue: boolean;
  /** The moment this copy must be updated before it opens. Counted from the first time this copy saw the update. */
  enforceAt: string | null;
  daysUntilEnforce: number | null;
  downloadUrl: string | null;
  /** Where installers are hosted, if the signed notice says so. */
  feedUrl: string | null;
  /** Signed hashes of the installers. */
  installerHashes: Array<{ name: string; sha512: string }>;
}

export function blankStatus(currentVersion: string, configured: boolean): UpdateStatus {
  return {
    configured,
    currentVersion,
    level: 'none',
    lastCheckedAt: null,
    lastError: null,
    latestVersion: null,
    title: null,
    notes: [],
    publishedAt: null,
    showNotice: false,
    promptDue: false,
    enforceAt: null,
    daysUntilEnforce: null,
    downloadUrl: null,
    feedUrl: null,
    installerHashes: [],
  };
}

/** Calendar days between two moments, in the computer's own time zone. */
function calendarDays(from: Date, to: Date): number {
  return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);
}

/**
 * Pure function: decides what the app should do, given a verified notice.
 *
 * The grace period (`enforce_after_days`, normally 10) starts on the day this copy FIRST saw the update, that is the
 * first time the app was opened after the update was published, not on the day it was published.
 * `pendingSince` is that moment. After the grace period a required update must be installed before the app opens.
 */
export function evaluateUpdate(
  p: ManifestPayload,
  currentVersion: string,
  now: Date,
  pendingSince?: string | null,
  lastPromptAt?: string | null,
): Omit<UpdateStatus, 'configured' | 'lastCheckedAt' | 'lastError'> {
  const published = Date.parse(p.published_at);
  const base = blankStatus(currentVersion, true);
  if (Number.isNaN(published) || !parseVersion(p.latest_version) || !parseVersion(currentVersion) || !isSafeDownloadUrl(p.download_url)) return base;

  const behind = compareVersions(currentVersion, p.latest_version) < 0;
  if (!behind) return { ...base, latestVersion: p.latest_version };

  const minVersion = p.min_version && parseVersion(p.min_version) ? p.min_version : p.latest_version;
  const mustUpdate = compareVersions(currentVersion, minVersion) < 0;
  const sinceMs = pendingSince && !Number.isNaN(Date.parse(pendingSince)) ? Date.parse(pendingSince) : now.getTime();
  const enforceAtMs = sinceMs + p.enforce_after_days * 86_400_000;
  const required = mustUpdate && now.getTime() >= enforceAtMs;
  const last = lastPromptAt && !Number.isNaN(Date.parse(lastPromptAt)) ? new Date(lastPromptAt) : null;
  const promptDue = mustUpdate && !required && (!last || calendarDays(last, now) >= REMIND_EVERY_DAYS);

  return {
    currentVersion,
    level: required ? 'required' : 'available',
    latestVersion: p.latest_version,
    title: p.title,
    notes: p.notes,
    publishedAt: p.published_at,
    showNotice: true,
    promptDue,
    enforceAt: mustUpdate ? new Date(enforceAtMs).toISOString() : null,
    daysUntilEnforce: mustUpdate ? Math.max(0, Math.ceil((enforceAtMs - now.getTime()) / 86_400_000)) : null,
    downloadUrl: p.download_url,
    feedUrl: p.feed_url && isSafeDownloadUrl(p.feed_url) ? p.feed_url : null,
    installerHashes: p.files ?? [],
  };
}

// ------------------------------------------------------------ installing from inside the app

export type InstallPhase = 'idle' | 'checking' | 'downloading' | 'verifying' | 'ready' | 'error';

export interface InstallState {
  /** False for portable builds, development runs and anything else that cannot replace itself. */
  supported: boolean;
  phase: InstallPhase;
  percent: number;
  version: string | null;
  error: string | null;
}

export function blankInstallState(supported: boolean): InstallState {
  return { supported, phase: 'idle', percent: 0, version: null, error: null };
}

/**
 * The app only installs a version that the signed notice announced. A release that someone slipped onto the
 * download page without your signature is ignored. Returns a short reason when the install must not go ahead.
 */
export function installBlockReason(status: Pick<UpdateStatus, 'level' | 'latestVersion'>, offeredVersion: string): string | null {
  if (status.level === 'none' || !status.latestVersion) return 'No update has been announced.';
  if (!parseVersion(offeredVersion)) return 'The offered version is not valid.';
  if (offeredVersion !== status.latestVersion) return 'The new version is not ready to download yet. Please try again later.';
  return null;
}
