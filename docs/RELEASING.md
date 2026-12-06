# Publishing a new version

Everything is checked on your own computer first, so GitHub only has to be touched once.

## Once, before the very first release

1. `npm install`
2. `npm run keys:generate`: makes your **signing key** and puts the public half into `src/shared/config.ts`.
3. **Back up** `~/.ariadne-keys/update-private.pem` somewhere safe and offline. If you lose it, installed copies can never be updated again. Never put it on GitHub or on the server.
   This step is **not optional**: the build commands (`npm run dist:win` and the others) refuse to run until the matching private key is on your computer, so you can never publish an app that nobody could update. After `keys:generate`, upload the changed `src/shared/config.ts` to GitHub too.
4. In `src/shared/config.ts` check `GITHUB_OWNER`, `GITHUB_REPO` and (if you have a server) `UPDATE_SERVER`. See [VPS.md](VPS.md).

## Every release

1. Change `version` in `package.json` (for example `1.0.1`) and add a `## 1.0.1` section to `CHANGELOG.md`.
2. Check everything on your computer (about 2 minutes). In Git Bash:
   ```bash
   bash scripts/verify.sh
   ```
   It runs the type check, the unit tests, a build, and then **starts the real app** and clicks through it. If it ends with "Everything passed", it is safe to go on.
3. Build the installers. On Windows: `npm run dist:win` (macOS: `npm run dist:mac`, Linux: `npm run dist:linux`). The files appear in `release/`. Nothing is uploaded by this command.
4. Sign the notice (this adds the fingerprint of every installer):
   ```bash
   npm run update:sign -- --note "Faster start" --note "New: renewal dates"
   ```
   Add `--feed https://ariadne-updates.nettfreedaily.xyz/ariadne/` if the installers are on your own server. By default the update is **required**: a reminder box opens every other day for 10 days, counted from the first time each computer opens the app after the release, and after that the app asks for the update before it opens (the guide itself is never touched, and a copy of the file can still be saved). Add `--optional` for a release nobody is forced to install.
5. Publish. Choose one or both:
   - **Your server:** `bash tools/publish-vps.sh --from-github root@your-address`. Do the GitHub release first (below) and make the repository public: the server then downloads the installers from GitHub itself and checks every file against the fingerprint in your signed `update.json`. Only two tiny files leave your computer, which matters on a slow internet connection. (`bash tools/publish-vps.sh root@your-address` without the option uploads everything from your computer instead.)
   - **GitHub:** on the repository page choose *Releases → Draft a new release*, create the tag `v1.0.1`, attach everything from `release/` (the `.exe`, `.dmg`, `.zip`, `.AppImage`, `.deb`, the `latest*.yml` files and the `.blockmap` files) **and `update.json`**, then publish. `update.json` must be attached to every release, because the app looks for it in the latest one.
6. Check it: `npm run check:server`.
7. On a computer that has the **previous** version installed, open the app. Within a few seconds the update box appears. Click **Install now** and then **Restart to finish**.

## About GitHub Actions

The workflow in `.github/workflows/build.yml` runs **only when you start it by hand** (Actions tab → Build → Run workflow). Uploading files, creating releases or pushing tags never starts it. You do not need it: step 2 and 3 do the same on your own computer. It exists for building the macOS and Linux installers when you do not have those computers.

## Notes

- Windows shows a SmartScreen warning for apps that are not code-signed ("More info" → "Run anyway"). A certificate removes it; it is optional.
- On macOS, updating from inside the app needs a code-signed app. Without it macOS users get the download button instead. Windows installer and Linux AppImage copies update themselves.
- Portable Windows copies and `.deb` copies cannot replace themselves. They also get the download button.
