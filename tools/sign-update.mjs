#!/usr/bin/env node
// Signs the update notice (update.json) that tells installed copies a new version exists.
//
//   npm run update:sign -- --note "Faster start" --note "New: renewal dates"
//
// What it does for you:
//   - takes the version from package.json
//   - points the download button at your GitHub releases page
//   - makes the update REQUIRED: 10 days after a computer first opens the app following the release, it must update to open
//     (use --optional to publish an update nobody is forced to install)
//   - signs everything with your private key and writes update.json
// Then attach update.json to the same GitHub release as the installers.
//
// Extra options: --optional, --no-key-check (tests only), --feed https://updates.mysite.com/ariadne/ (installers hosted on your own server), --release-dir release, --no-files
// Advanced: --in my-draft.json uses a hand-written draft (see tools/update.draft.json); --key, --out, --version, --require.
import { createPrivateKey, sign } from 'node:crypto';
import { createHash, createPublicKey } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const val = (n, d) => (has(n) ? args[args.indexOf(n) + 1] : d);
const all = (n) => args.flatMap((a, i) => (a === n ? [args[i + 1]] : []));
const die = (m) => { console.error('Error: ' + m); process.exit(1); };
const semver = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

// Keys made before the rename live in ~/.zimo-handover-keys; keep using them if they are still there.
const newKey = join(homedir(), '.ariadne-keys', 'update-private.pem');
const oldKey = join(homedir(), '.zimo-handover-keys', 'update-private.pem');
const keyFile = resolve(val('--key', existsSync(newKey) || !existsSync(oldKey) ? newKey : oldKey));
const outFile = resolve(val('--out', 'update.json'));

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const cfg = readFileSync('src/shared/config.ts', 'utf8');
const owner = /GITHUB_OWNER\s*=\s*'([^']+)'/.exec(cfg)?.[1];
const repo = /GITHUB_REPO\s*=\s*'([^']+)'/.exec(cfg)?.[1];

let draft = {};
if (has('--in')) {
  try { draft = JSON.parse(readFileSync(resolve(val('--in')), 'utf8')); } catch (e) { die(`cannot read ${val('--in')}: ${e.message}`); }
}

const version = val('--version', draft.latest_version ?? pkg.version);
const notes = draft.notes ?? all('--note');
// Fingerprints of the installers: the app refuses to install any file that does not match.
const releaseDir = resolve(val('--release-dir', 'release'));
const files = [];
if (!has('--no-files') && !draft.files && existsSync(releaseDir)) {
  for (const f of readdirSync(releaseDir).sort()) {
    if (!/\.(exe|zip|AppImage|deb|dmg)$/.test(f) || /portable/i.test(f)) continue;
    if (!/^[A-Za-z0-9._ +()-]+$/.test(f)) { console.warn(`Skipping "${f}": the name has unusual characters.`); continue; }
    files.push({ name: basename(f), sha512: createHash('sha512').update(readFileSync(join(releaseDir, f))).digest('base64') });
  }
}
const now = new Date();
const payload = {
  schema: 1,
  // seq must only ever go up. Unix seconds does that automatically.
  seq: draft.seq ?? Math.floor(now.getTime() / 1000),
  published_at: draft.published_at ?? now.toISOString(),
  latest_version: version,
  // By default every older copy must update: 10 days after the first time it is opened following this release,
  // the app asks for the update before it will open. Use --optional for a release nobody is forced to install.
  min_version: draft.min_version ?? (has('--optional') ? '0.0.1' : version),
  notice_days: draft.notice_days ?? 2,
  enforce_after_days: draft.enforce_after_days ?? 10,
  title: draft.title ?? `Version ${version} is available`,
  notes,
  feed_url: val('--feed', draft.feed_url),
  files: draft.files ?? (files.length ? files : undefined),
  download_url: draft.download_url ?? (owner && repo ? `https://github.com/${owner}/${repo}/releases/latest` : undefined),
};

if (!semver.test(payload.latest_version ?? '')) die('the version must look like 1.2.3');
if (!semver.test(payload.min_version)) die('min_version must look like 1.2.3');
if (!payload.title || payload.title.length > 80) die('title is required (80 characters max)');
if (!Array.isArray(payload.notes) || payload.notes.length > 12 || payload.notes.some((n) => typeof n !== 'string' || !n || n.length > 220)) die('notes: up to 12 lines, each up to 220 characters');
if (!/^https:\/\//.test(payload.download_url ?? '')) die('download_url must start with https:// (set GITHUB_OWNER and GITHUB_REPO in src/shared/config.ts)');
if (payload.feed_url && !/^https:\/\/[^/\s]+\/(.*\/)?$/.test(payload.feed_url)) die('--feed must be an https:// address ending with a slash, for example https://updates.mysite.com/ariadne/');
if (!payload.files) console.warn('Warning: no installer hashes were added (no files found in ' + releaseDir + '). Build first with npm run dist:win, or pass --release-dir.');
if (payload.notes.length === 0) console.warn('Tip: add a few lines about what is new with --note "..."');

const payloadText = JSON.stringify(payload);
let key;
try { key = createPrivateKey(readFileSync(keyFile)); } catch (e) { die(`cannot read the private key at ${keyFile}: ${e.message}\nCreate one with: npm run keys:generate`); }
// The app only trusts notices signed with the key built into it. Catch a wrong key now, not after publishing.
try {
  const builtIn = /UPDATE_PUBLIC_KEY_PEM\s*=\s*`([^`]+)`/.exec(cfg)?.[1];
  const mine = createPublicKey(key).export({ type: 'spki', format: 'pem' }).toString().trim();
  if (!has('--no-key-check') && builtIn && createPublicKey(builtIn).export({ type: 'spki', format: 'pem' }).toString().trim() !== mine) {
    die(`this private key does not match the public key inside the app (src/shared/config.ts).\nThe app would ignore this notice. Either use the private key that was created together with that public key,\nor run: npm run keys:generate   (this replaces the public key in the code; do it before your first release).`);
  }
} catch (e) { if (!String(e.message).startsWith('Error')) throw e; }
const signature = sign(null, Buffer.from(payloadText, 'utf8'), key).toString('base64');
writeFileSync(outFile, JSON.stringify({ alg: 'ed25519', payload: payloadText, signature }, null, 2) + '\n');
console.log(`Signed notice for version ${payload.latest_version} written to ${outFile}`);
console.log(payload.min_version === payload.latest_version ? `Older copies get a reminder every other day, and must update ${payload.enforce_after_days} days after the first time they are opened following this release.` : 'This update is optional: older copies keep working and only see the update box.');
if (payload.files) console.log(`Hashed ${payload.files.length} installer file(s): ${payload.files.map((f) => f.name).join(', ')}`);
if (payload.feed_url) console.log(`The app will download installers from ${payload.feed_url}`);
console.log('Next: attach this file, named exactly update.json, to the GitHub release.');
