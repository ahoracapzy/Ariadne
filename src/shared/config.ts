/**
 * Build-time configuration. Everything you may want to change when you make this app your own is here.
 *
 * GITHUB_OWNER / GITHUB_REPO   Where releases are published on GitHub (also written under `publish:` in electron-builder.yml).
 * UPDATE_SERVER                Your own server for update files (see docs/VPS.md). Optional but recommended.
 * UPDATE_PUBLIC_KEY_PEM        Public half of YOUR signing key. Generate the pair with `npm run keys:generate`,
 *                              which also rewrites the block below.
 */
export const APP_NAME = 'Ariadne';
export const APP_ID = 'app.ariadne.desktop';

/**
 * Where the releases live on GitHub. The same two names must appear under `publish:` in electron-builder.yml
 * (a test checks that they match).
 */
export const GITHUB_OWNER = 'ahoracapzy';
export const GITHUB_REPO = 'Ariadne';
export const RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
/** Printed on the guide so a family member knows where to get the free app. */
export const HOMEPAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;

/**
 * YOUR OWN SERVER (optional, recommended). Change this one line to the address where you serve the update files
 * (see docs/VPS.md). Until you do, the placeholder is simply skipped. It must be https:// and end with a slash.
 * Anyone who forks the code puts their own server here and their own key below.
 */
export const UPDATE_SERVER = 'https://ariadne-updates.nettfreedaily.xyz/ariadne/';

/**
 * Where the app looks for the signed notice, in this order: your server first, GitHub as the fallback.
 * The first one that answers with a valid, newer notice wins. Placeholders (example.com) are skipped.
 */
export const UPDATE_URLS: string[] = [`${UPDATE_SERVER}update.json`, `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/update.json`];

// <PUBLIC_KEY_BEGIN>
export const UPDATE_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA86HhbMIXOwUlLHJZh4BVpdxJX9r0nqEUK1bu/1JaJoA=
-----END PUBLIC KEY-----`;
// <PUBLIC_KEY_END>

export const UPDATE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
export const UPDATE_FETCH_TIMEOUT_MS = 8000;
export const UPDATE_MAX_BYTES = 64 * 1024;

/** An https address that is not the example.com placeholder. */
export function isRealUpdateUrl(u: string): boolean {
  try {
    const url = new URL(u);
    const h = url.hostname;
    return url.protocol === 'https:' && !(h === 'example.com' || h.endsWith('.example.com') || h.endsWith('.example'));
  } catch {
    return false;
  }
}

/** True when at least one update address is real. */
export function isUpdateConfigured(urls: string[] = UPDATE_URLS): boolean {
  return urls.some(isRealUpdateUrl);
}
