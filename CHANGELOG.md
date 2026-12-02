# Changelog

## 1.0.0

First release.

**The guide**
- Seven sections: who to call, important documents, where things are, accounts and assets, phones and computers, bills and subscriptions, wishes and care.
- Guide mode, readiness score, starter templates (including one for crypto holders).
- Warnings when a note looks like a recovery phrase, private key, card number or written-out password.
- Renewal and expiry dates on documents, accounts and bills, with a "Coming up" list and a calendar file (reminder two weeks ahead).
- For each account: what should happen afterwards (keep open, save the data first, memorialise, close) and how the 2-step login works.
- Digital legacy checklist: Apple Legacy Contact, Google Inactive Account Manager, Facebook and Instagram legacy contact, password-manager emergency access, with who was chosen and where the key is kept.
- "How your family opens the digital copy": where the file is, who holds the passphrase, who can help.

**Printing and backups**
- Printable PDF: cover with a "call these people first" box, how to open the digital copy, a page of calm first steps for the family, one card per entry, digital legacy settings. Rendered from memory, no temporary file.
- Encrypted backups, three-month review reminder, automatic copies to a folder or USB stick (last seven days kept).

**Protection**
- Optional passphrase encryption (scrypt + AES-256-GCM), automatic lock.
- Family key cards: split the passphrase into 2 to 7 printable cards, any few open the guide, with typo detection and an unlock screen for them.

**Updates**
- Signed update notices (Ed25519) from your own server and from GitHub, tried in that order.
- Install from inside the app: download, SHA-512 check against the signed notice, restart. A swapped installer is deleted and never installed.
- Required updates with a 10 day grace period counted from the first time each computer opens the app after the release. A reminder box opens every other day; after day 10 the app shows an update screen until it is updated. The guide is never changed, and a copy of the file can still be saved. `--optional` publishes a release nobody is forced to install.

**Everything else**
- Nine languages (English, Spanish, French, German, Portuguese, Russian, Turkish, Arabic with right-to-left layout, Simplified Chinese); the printed guide and calendar files follow the chosen language.
- Folding menu, remembered window size and position, layouts that work in small windows.
- Electron 45.
