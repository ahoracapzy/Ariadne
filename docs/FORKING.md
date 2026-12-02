# Making your own version

The code is MIT licensed. You may rename it, change it and publish it. To keep updates working **for your users**, and not mix them up with the original, change these in order:

| What | Where |
|---|---|
| App name and id | `package.json` (`name`, `productName`, `repository`), `electron-builder.yml` (`appId`, `productName`), `src/shared/config.ts` (`APP_NAME`, `APP_ID`) |
| Your GitHub names | `src/shared/config.ts` (`GITHUB_OWNER`, `GITHUB_REPO`) and the same two names under `publish:` in `electron-builder.yml` (a test checks they match) |
| Your update server | `src/shared/config.ts` (`UPDATE_SERVER`). See [VPS.md](VPS.md) |
| **Your signing key** | `npm run keys:generate`. This replaces the public key in the code with **yours**. Without it, the app would trust the original author's key |
| Icon | `build/icon.png` (and `build/icon.ico` / `.icns` if you made them) |
| Texts | `src/shared/locales/*.ts` (the name appears in the welcome texts) |
| Author and licence | `package.json` (`author`), `LICENSE`, `CITATION.cff` |

Then run `bash scripts/verify.sh`. The tests will tell you if the names disagree anywhere.

**Updates are separated by the key.** A copy of the app only accepts notices signed by the key built into it. Your build trusts only your key, so you can never push an update to the original's users and they can never push one to yours.
