# Security

## What the app protects, and how

| Area | Design |
|---|---|
| Data at rest | Optional passphrase. Key derived with scrypt (N=32768, r=8, p=1), data sealed with AES-256-GCM. The file header is authenticated, so changing the KDF settings breaks decryption. |
| Wrong guesses | After three failed attempts the app waits 1 s, 2 s, 4 s ... up to 30 s. |
| Writes | Written to a temporary file, flushed, then swapped in. One previous copy is kept as `vault.json.bak`. Files are created with mode `0600`. |
| Renderer | `contextIsolation`, `sandbox`, no Node integration, strict CSP (`connect-src 'none'`), all navigation and new windows denied, all permission requests denied, all http(s)/ws requests from the interface cancelled. |
| IPC | Only a small typed API is exposed. Every call checks that it comes from the app's own page, and every payload is validated with a schema. |
| Imports | Backups are validated against the same schema, and KDF parameters in a file are bounded so a hostile file cannot exhaust memory. |
| PDF | Built from escaped text and rendered in a hidden window with JavaScript switched off, **from memory** (a `data:` address). No readable copy of the guide is written to a temporary file. Only an unusually large guide falls back to a private temporary file that is deleted immediately. |
| Runtime | Electron 45 (a patched release). Keep it current: run `npm audit` and update Electron every few months. |
| Packaging | Electron fuses turn off `RunAsNode`, the `NODE_OPTIONS` variable and the inspector flags, and enforce loading from the asar. A packaged app also refuses to start with a Chromium remote-debugging or inspect switch. |
| Secrets in notes | A local detector warns about recovery phrases, private keys, card numbers and written-out passwords. It only warns. |

## Updates: what is trusted, and why

Updates have **two independent layers**, and both must pass:

1. **A signed notice** (`update.json`). It is signed with the publisher's Ed25519 private key. The app contains only the matching public key and ignores anything else. A notice older than one already seen (`seq`) is rejected as a replay. The notice names the new version, can name the server the installers come from (`feed_url`) and contains the **SHA-512 fingerprint of every installer**.
2. **The installer itself.** When the person clicks *Install now*, the app downloads the file, computes its SHA-512 and compares it with the signed fingerprint. A file that does not match, or that is not listed, is **deleted and never installed**. Nothing is applied silently: the new version is installed only through the *Restart to finish* button. The downloader's own checksum check applies as well.

What this means: someone who takes over the update server, or the GitHub release page, can **delay** an update or withhold one, but cannot make installed copies run a different program, because they do not hold the signing key. Keep the private key offline and backed up. If it is lost, installed copies can no longer be updated (a new public key would have to ship in a new manual install).

Where the app connects: (1) a plain `GET` of the signed notice, at start-up and every 12 hours, from your server and from the GitHub release as a fallback, with no cookies, identifiers or data about the user; (2) the installer download, only after a click; (3) the system browser, only to open the download page, and only for `https://` addresses. A development run never makes any of these.

Platform notes: Windows installers and Linux AppImage copies update in place. macOS updates in place only when the app is code-signed, otherwise the download page is shown. Builds are not code-signed unless you add a certificate, so Windows SmartScreen may warn on first run. The two layers above protect the update path regardless.

## Update rules: reminders, then a required update, and the data is never touched

Every update the publisher signs is **required by default** (`--optional` makes one that is not).

- The 10-day grace period starts the first time **this computer** sees the update, which is the first time the app is opened after the release, not the publish date. The date is stored locally and survives restarts, so closing the app does not pause the clock.
- During the grace period a reminder box opens every other day, at most once per calendar day.
- After the grace period the app shows only an *Update required* screen. The guide cannot be opened, unlocked or saved through the app until it is updated. The main process enforces this, not just the interface.
- The update never changes the guide. The file stays on disk untouched, and the update screen can still **save a copy of the file exactly as it is**, without unlocking it, so the owner is never trapped.
- Once the app is up to date, the clock is forgotten.

Limits: this is for honest users and for pushing important fixes. The code is open source, so anyone can build a copy without the rule, and someone who sets the computer's clock back can stretch the period. It is not a security boundary.

## Family key cards

The passphrase can be split into 2 to 7 cards with Shamir secret sharing over GF(256). Any `k` cards rebuild it; fewer reveal nothing about it. Each card carries a version, `k`, its index, a random set id and a CRC-32, so a typo is reported as a typo, and cards from different sets are recognised. The codes are written straight into a PDF in the main process and are **never sent to the interface**. The app confirms the passphrase before making cards, and forgets that cards exist if the passphrase is changed or removed (old cards then open nothing).

Limits: a card is paper. Whoever holds `k` cards holds the passphrase, so give them to different people and places. The file itself is still protected by the passphrase and by scrypt; the card codes add no way to bypass them.

## Automatic copies

If you choose a folder, the app writes a copy of the guide there a few seconds after each change (and keeps the last seven days). It is the same file the app keeps, so it is encrypted exactly when your guide is. If the guide has no passphrase, the copies are plain text and the app says so next to the setting. The folder is chosen only through the system folder dialog.

## Dependencies

`npm audit --omit=dev` should report no known vulnerabilities in what the app ships. The one runtime package is `electron-updater` (from the electron-builder project). It is loaded only when someone clicks *Install now*, and its network session is locked down like the interface's. React, zod, @scure/bip39 and the fonts are bundled at build time. Remaining advisories, if any, are in build tooling only and never reach users.

## Limits you should know about

- The app is open source. Anyone can build a copy without the update check; the update rule is a nudge for honest users, not a security boundary.
- Encryption protects the file at rest. Malware running as the same user can read the app's memory while it is unlocked.
- A forgotten passphrase cannot be recovered. That is deliberate. Key cards, a sealed envelope and a printed guide exist for that reason.
- The secret detector is a heuristic and can miss things.
- Installers are not code-signed by default.

## Reporting a vulnerability

Please open a private security advisory on the repository, or email the address in the repository profile. Do not post details in a public issue. Include the version, steps to reproduce and the impact.
