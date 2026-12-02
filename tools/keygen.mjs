#!/usr/bin/env node
// Creates the Ed25519 key pair that signs your update notices.
//   npm run keys:generate            -> keys in ~/.ariadne-keys, public key written into src/shared/config.ts
//   npm run keys:generate -- --out ./somewhere --no-patch
// The PRIVATE key never goes into git and never into the app. Keep a backup of it: if you lose it,
// you must ship a new app build with a new public key before you can send update notices again.
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const out = resolve(val('--out', join(homedir(), '.ariadne-keys')));
const priv = join(out, 'update-private.pem');
const pub = join(out, 'update-public.pem');

if (existsSync(priv) && !flag('--force')) {
  console.error(`A private key already exists at ${priv}.\nUse --force only if you really want to replace it (old notices will stop verifying).`);
  process.exit(1);
}
mkdirSync(out, { recursive: true, mode: 0o700 });
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString().trim();
writeFileSync(priv, privPem, { mode: 0o600 });
writeFileSync(pub, pubPem + '\n');

if (!flag('--no-patch')) {
  const cfgPath = resolve('src/shared/config.ts');
  const cfg = readFileSync(cfgPath, 'utf8');
  const block = /\/\/ <PUBLIC_KEY_BEGIN>[\s\S]*?\/\/ <PUBLIC_KEY_END>/;
  if (!block.test(cfg)) {
    console.error('Could not find the PUBLIC_KEY markers in src/shared/config.ts');
    process.exit(1);
  }
  writeFileSync(cfgPath, cfg.replace(block, `// <PUBLIC_KEY_BEGIN>\nexport const UPDATE_PUBLIC_KEY_PEM = \`${pubPem}\`;\n// <PUBLIC_KEY_END>`));
  console.log('Public key written into src/shared/config.ts. Rebuild the app so it contains it.');
}
console.log(`\nPrivate key: ${priv}   (keep secret, back it up)\nPublic key:  ${pub}`);
