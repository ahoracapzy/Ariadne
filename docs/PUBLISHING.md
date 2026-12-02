# Publishing checklist (everything through the GitHub website)

You do not need Git or Git Bash for any of this. Tick the boxes in order.

## 1. Before you upload (on your computer, once)

- [ ] `npm install`, then `npm run keys:generate`. This makes **your** update-signing key. Back up `~/.ariadne-keys/update-private.pem` somewhere safe and offline. Never upload it (`*.pem` is in `.gitignore`, but never put it in the upload folders either).
- [ ] If you have a server: set `UPDATE_SERVER` in `src/shared/config.ts` (see [VPS.md](VPS.md)).
- [ ] `bash scripts/verify.sh` ends with "Everything passed".

## 2. Create the repository and upload the files

- [ ] On github.com: **New repository**. Name `Ariadne`, **Private** for now (you will make it public later), and leave "Add a README" and the other boxes **unticked**.
- [ ] On the empty repository page click **uploading an existing file**.
- [ ] The upload package has three folders because the website accepts at most 100 files at a time. Do them one after the other:
  - **STEP-1**: open it. You will see **one folder named `docs`**. Drag **that folder itself** into the browser. Wait for the list, write "Add docs", press **Commit changes**.
  - **STEP-2**: the same: drag the **folder named `src`**. Then "Add file", "Upload files" for the next one.
  - **STEP-3**: this one is different: open it, select **everything inside** (many folders and files) and drag them all. Press **Commit changes**.
- [ ] Check: the repository's top level must show the folders `.github`, `build`, **`docs`**, `scripts`, `server`, **`src`**, `tests`, `tools` and the files `README.md`, `package.json` and so on. If you see folders named `main`, `renderer` or `images` at the top level, you dragged what was *inside* `src` or `docs`: delete the repository (Settings, bottom, Danger Zone) and start again.
- [ ] **Do not** upload `node_modules`, `dist`, `release` or any `.pem` file.

Nothing you upload starts a build: the only workflow runs when you press **Run workflow** yourself.

## 3. Make it public, then findable (this is where visits come from)

- [ ] A **private** repository cannot be seen, downloaded from or given a Pages site. When you are happy with everything: **Settings → General → scroll to the bottom → Danger Zone → Change visibility → Make public**. (Updates from your own server keep working either way.)

- [ ] **About** box (the gear icon, top right of the repository):
  - Description: `Free, offline, open-source letter of instruction and family emergency guide: who to call, where documents, keys, accounts and crypto wallets are, what to do first. Digital legacy checklist, family key cards, renewal reminders. Windows, macOS, Linux. 9 languages.`
  - Website: `https://ahoracapzy.github.io/Ariadne/`
  - Topics (add all 20): `letter-of-instruction` `estate-planning` `digital-legacy` `digital-estate` `end-of-life-planning` `emergency-preparedness` `family-emergency-plan` `crypto-inheritance` `self-custody` `hardware-wallet` `shamir-secret-sharing` `offline-first` `privacy` `open-source` `electron` `desktop-app` `i18n` `windows` `macos` `linux`
- [ ] **Settings → General → Social preview**: upload `docs/social-preview.png`.
- [ ] **Settings → Pages**: Source "Deploy from a branch", branch `main`, folder `/docs`. After a minute the landing page is live at the Website address above (free for public repositories).
- [ ] **Search Console** (search.google.com/search-console): add the Pages address and submit `https://ahoracapzy.github.io/Ariadne/sitemap.xml`.
- [ ] Pin the repository on your profile.
- [ ] Optional: **Settings → Actions → General → Disable actions**, if you want to be sure nothing ever runs. You lose nothing: building is done on your computer.

## 4. First release

Follow [RELEASING.md](RELEASING.md): build the installers on your computer, sign the notice, create the release on the website, attach the installers **and `update.json`**.

## 5. Tell people (the first 100 stars)

- [ ] Post once each, with a screenshot, where people already discuss the topic: r/selfhosted, r/privacy, r/cryptocurrency (self-custody inheritance is a hot topic), r/Bitcoin and r/ethereum if allowed, Hacker News "Show HN", Product Hunt, and local-language communities (the README is written in nine languages for exactly this).
- [ ] Lead with the problem ("if I die tomorrow, my family cannot find my accounts or my crypto"), not with the technology.
- [ ] Ask native speakers to check their language file. Every contributor is one more person who shares the project.

## 6. Keep it healthy

- [ ] Every few months: `npm audit` and update Electron. It ships security fixes often.
- [ ] Every release: update `CHANGELOG.md`, bump `version`, sign a new `update.json` ([RELEASING.md](RELEASING.md)).
