#!/usr/bin/env node
// Stops you from building installers that could never be updated.
// The app only trusts update notices signed by the private key that belongs to the public key inside it.
// This checks that you HAVE that private key on this computer. It runs automatically before `npm run dist`.
//   node tools/check-key.mjs            (set ARIADNE_SKIP_KEY_CHECK=1 to skip, for example on a build server)
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

if (process.env.ARIADNE_SKIP_KEY_CHECK === '1') process.exit(0);
const args = process.argv.slice(2);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const cfgFile = resolve(val('--config', 'src/shared/config.ts'));
const builtIn = /UPDATE_PUBLIC_KEY_PEM\s*=\s*`([^`]+)`/.exec(readFileSync(cfgFile, 'utf8'))?.[1];
const candidates = [val('--key', ''), join(homedir(), '.ariadne-keys', 'update-private.pem'), join(homedir(), '.zimo-handover-keys', 'update-private.pem')].filter(Boolean);
const found = candidates.filter((f) => existsSync(f));
const die = (m) => { console.error('\nSTOP: ' + m + '\n'); process.exit(1); };

if (!builtIn) die('No public key was found in src/shared/config.ts.');
if (found.length === 0) die('There is no private signing key on this computer.\nWithout it you could never send an update to the app you are about to build.\nRun this first:  npm run keys:generate   (then back up the file it prints), and build again.');
const spki = (keyObject) => keyObject.export({ type: 'spki', format: 'pem' }).toString().trim();
const wanted = spki(createPublicKey(builtIn));
for (const f of found) {
  try { if (spki(createPublicKey(createPrivateKey(readFileSync(f)))) === wanted) process.exit(0); } catch { /* try the next one */ }
}
die('A private key exists (' + found[0] + '), but it does NOT belong to the public key inside the app.\nUpdates signed with it would be ignored by the app you are about to build.\nRun:  npm run keys:generate -- --force   (this replaces the public key in the code), then build again.');
