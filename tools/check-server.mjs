#!/usr/bin/env node
// Looks at your update server the way the app does and tells you, in plain words, whether it will work.
//   npm run check:server
// Checks: the notice can be fetched, its signature is valid for the key inside the app, the installers it lists exist.
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const cfg = readFileSync('src/shared/config.ts', 'utf8');
const pem = /UPDATE_PUBLIC_KEY_PEM\s*=\s*`([^`]+)`/.exec(cfg)?.[1];
const owner = /GITHUB_OWNER\s*=\s*'([^']+)'/.exec(cfg)?.[1];
const repo = /GITHUB_REPO\s*=\s*'([^']+)'/.exec(cfg)?.[1];
const server = /UPDATE_SERVER\s*=\s*'([^']+)'/.exec(cfg)?.[1];
const urls = [`${server}update.json`, `https://github.com/${owner}/${repo}/releases/latest/download/update.json`];
const isPlaceholder = (u) => /(^|\.)example\.(com|org)\//.test(u) || /\.example\//.test(u);
let bad = 0;
const ok = (m) => console.log('  OK   ' + m);
const no = (m) => { bad++; console.log('  FAIL ' + m); };

async function get(url, method = 'GET') {
  const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'ariadne-check' } });
  return res;
}

for (const url of urls) {
  console.log(`\n${url}`);
  if (isPlaceholder(url)) { console.log('  --   still the example address; set UPDATE_SERVER in src/shared/config.ts'); continue; }
  let text;
  try {
    const res = await get(url);
    if (res.status === 404) { console.log('  --   nothing published here yet'); continue; }
    if (!res.ok) { no(`the server answered ${res.status}`); continue; }
    text = await res.text();
  } catch (e) { no(`could not reach it: ${e.message}`); continue; }
  let env, payload;
  try {
    env = JSON.parse(text);
    payload = JSON.parse(env.payload);
    const good = verify(null, Buffer.from(env.payload, 'utf8'), createPublicKey(pem), Buffer.from(env.signature, 'base64'));
    good ? ok(`the signature is valid (version ${payload.latest_version}, notice number ${payload.seq})`) : no('the signature does NOT match the key inside the app, so the app would ignore this notice');
  } catch (e) { no(`this is not a valid notice: ${e.message}`); continue; }
  const feed = payload.feed_url;
  feed ? ok(`installers are fetched from ${feed}`) : ok('installers are fetched from the GitHub release');
  if (!payload.files?.length) console.log('  --   no installer fingerprints in this notice (add them by building first, then signing)');
  const base = feed ?? `https://github.com/${owner}/${repo}/releases/download/v${payload.latest_version}/`;
  for (const f of payload.files ?? []) {
    try {
      const res = await get(base + encodeURIComponent(f.name), 'HEAD');
      res.ok ? ok(`${f.name} is there`) : no(`${f.name} answered ${res.status}`);
    } catch (e) { no(`${f.name}: ${e.message}`); }
  }
  if (feed) {
    for (const y of ['latest.yml', 'latest-mac.yml', 'latest-linux.yml']) {
      try { const res = await get(feed + y, 'HEAD'); res.ok ? ok(`${y} is there`) : console.log(`  --   ${y} answered ${res.status} (fine if you do not build for that system)`); } catch { /* skip */ }
    }
  }
}
console.log(bad ? `\n${bad} problem(s) found.` : '\nEverything that exists looks right.');
process.exit(bad ? 1 : 0);
