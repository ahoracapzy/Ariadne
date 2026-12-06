# Your own update server (a small VPS)

This lets every copy of the app, and every copy built from your code, receive updates from **your own server**, without depending on GitHub. GitHub stays in the list as a fallback.

**What the server does:** it only hands out static files over HTTPS. It holds no secrets and runs no program of yours. Even if someone broke into it, they could not push a fake update, because every update is checked against **your signature** and **your installer fingerprints** inside the app.

## Before you start

- A VPS running Ubuntu or Debian, and PuTTY (or any SSH program).
- A web address that points to it, for example `ariadne-updates.nettfreedaily.xyz`. If it is on Cloudflare, the record must be **DNS only** (grey cloud), not proxied, so the certificate can be issued.
- The project folder on your computer (the unzipped source).

## Option A: your server already runs nginx (this is your case)

Check once, in PuTTY: `ss -ltnp | grep -E ":80 |:443 "`. If the answer mentions `nginx`, use this option. Do **not** install Caddy next to it. Use a **new** address for Ariadne (not one that another site already uses): the script refuses an address that is already taken.

**1. Copy two small files to the server.** On your computer, open Git Bash in the project folder and run (it asks for the server password):

```bash
scp server/setup-nginx.sh server/nginx-site.conf root@ariadne-updates.nettfreedaily.xyz:~/
```

(No Git Bash? Copy the same two files with WinSCP into the server's home folder.)

**2. Run the setup.** In PuTTY:

```bash
bash setup-nginx.sh ariadne-updates.nettfreedaily.xyz
```

What it does, in plain words:

- makes the folder `/var/www/updates/ariadne` for the update files;
- adds **one** small website to nginx for this address only. Your other sites are not touched, and if nginx does not accept the new settings the script **undoes its own change**;
- checks that the new website answers;
- installs `certbot` from the Ubuntu package source if it is missing, gets a free HTTPS certificate (Let's Encrypt) and turns it on. It renews itself.

When it ends with **"Done."** the server is ready.

## Option B: a server with nothing on ports 80 and 443

Copy `server/setup-vps.sh` and `server/Caddyfile` the same way, then run `bash setup-vps.sh ariadne-updates.nettfreedaily.xyz`. It installs Caddy, which gets the certificate by itself.

## Tell the app where the server is

In `src/shared/config.ts` the line is already set for you:

```ts
export const UPDATE_SERVER = 'https://ariadne-updates.nettfreedaily.xyz/ariadne/';
```

(Anyone who builds your code and wants their own server changes this line and the signing key, see [FORKING.md](FORKING.md).)

## Publish a version

After you have built the installers (`npm run dist:win`):

```bash
npm run update:sign -- --feed https://ariadne-updates.nettfreedaily.xyz/ariadne/ --note "What is new"
bash tools/publish-vps.sh --from-github root@ariadne-updates.nettfreedaily.xyz
npm run check:server
```

- The first command signs the notice and adds the fingerprint of every installer.
- The second makes the **server** download the installers from your GitHub release (create the release first, attach the files of `release/` and `update.json`, and make the repository public). It checks every file against the fingerprint in your signed `update.json`, removes anything that does not match, and publishes `update.json` **last**, so nobody is told about a version before its files are there. Only two tiny files leave your computer, so a slow internet connection does not matter. (Without `--from-github` it uploads everything from your computer instead.)
- The third looks at the server the way the app does and tells you in plain words whether everything will work.

## If something is wrong

| What you see | Likely reason |
|---|---|
| `check:server` says it could not reach the server | The address does not point to the VPS yet, the Cloudflare record is orange (proxied), or ports 80/443 are closed in your provider's firewall |
| The certificate step fails | The address is still proxied, or DNS has not finished. Fix that and run the same script again, it is safe to repeat |
| `check:server` says the signature does **not** match | The notice was signed with a different key than the public key inside the app. Use the private key made together with it |
| 404 for the installer | A file was not uploaded, or its name differs from the one in `update.json`. Upload everything from `release/` |

## Good habits

- Keep the **private signing key** only on your own computer, with an offline backup. It never goes on the server.
- The server may be rebuilt at any time: nothing on it is precious. Run the setup again, upload the files again, and it works.
- To remove the website: delete `/etc/nginx/sites-available/ariadne-updates` and its link in `sites-enabled`, then `systemctl reload nginx`.
