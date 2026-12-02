# Contributing

Thank you for helping. The most useful contributions are **translations**, **bug reports** and **clearer wording**.

## Add or fix a translation

All texts live in `src/shared/locales/`. English (`en.ts`) is the source of truth.

1. Copy `en.ts` to a new file, for example `it.ts`, and translate the text after each `=`. Keep the keys and any `{placeholders}` exactly as they are.
2. Register the language in `src/shared/i18n.ts` (the `LANGS` list, with `dir: 'rtl'` for right-to-left languages) and in `src/shared/locales/index.ts`.
3. Run `npm test`. A test checks that your file has every key, no extra keys and the same placeholders.
4. Run `npm start` and click through the app. Check long words in buttons and the printed PDF (`Print and backup`).

Please keep the tone plain and warm: the people reading this guide may be grieving.

## Report a bug

Open an issue with your version (Settings > About), your system and the steps to reproduce. Never attach your vault file or a backup: it contains personal information.

## Code

```bash
npm install
npm start          # build and run
bash scripts/verify.sh     # type check, unit tests, build, and a real-app click-through (about 2 minutes)
```

Pictures for the README are made by the real app: `bash scripts/shoot-all.sh` (needs `xvfb-run` and poppler on Linux). The arrows and notes are defined in `scripts/shots-spec*.cjs`.

Keep two promises: nothing about the user leaves the computer (the only requests are the signed update notice and, after a click, the installer), and no secrets are stored. Changes that weaken either will not be accepted.
