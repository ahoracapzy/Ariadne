#!/usr/bin/env bash
# Adds ONE small website to a server that already runs nginx, to hand out Ariadne's update files over HTTPS.
# It does not touch your other sites. If anything goes wrong while writing the settings it undoes its own change.
#
# Before you run it: the address (for example updates.yourdomain.com) must already point to this server
# and must NOT be proxied (in Cloudflare: grey cloud, "DNS only"). Then, on the server, as root:
#
#   bash setup-nginx.sh updates.yourdomain.com
#
# Add --no-ssl to skip the certificate step (for testing).
set -euo pipefail

ADDRESS="${1:?Usage: bash setup-nginx.sh updates.yourdomain.com [--no-ssl]}"
NOSSL="no"; [ "${2:-}" = "--no-ssl" ] && NOSSL="yes"
[ "$(id -u)" -eq 0 ] || { echo "Please run this as root (or with sudo)."; exit 1; }
command -v nginx >/dev/null 2>&1 || { echo "nginx was not found. Use server/setup-vps.sh (Caddy) on a server without nginx."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
[ -f "$HERE/nginx-site.conf" ] || { echo "nginx-site.conf must be in the same folder as this script."; exit 1; }
reload() { systemctl reload nginx 2>/dev/null || nginx -s reload; }

if [ -d /etc/nginx/sites-available ] && [ -d /etc/nginx/sites-enabled ]; then
  CONF=/etc/nginx/sites-available/ariadne-updates; LINK=/etc/nginx/sites-enabled/ariadne-updates
else
  CONF=/etc/nginx/conf.d/ariadne-updates.conf; LINK=""
fi

# Never reuse an address that another site on this server already answers to.
# (Running the script again for the address it already set up is fine, so only check when our own file is not there yet.)
USED=0
if [ ! -f "$CONF" ]; then
  USED="$(nginx -T 2>/dev/null | grep -E "server_name[[:space:]]" | grep -cFw -- "$ADDRESS" || true)"
fi
if [ "${USED:-0}" -gt 0 ]; then
  echo "STOP: $ADDRESS is already used by another website on this server. Nothing was changed."
  echo "Choose a different address (for example ariadne-updates.yourdomain.com), point it at this server, and run this again."
  exit 1
fi

echo "== 1/4 Making the folder for the update files"
mkdir -p /var/www/updates/ariadne
chmod 755 /var/www/updates/ariadne   # only our own folder; other sites' folders are left alone

echo "== 2/4 Adding the website $ADDRESS to nginx"
[ -f "$CONF" ] && cp "$CONF" "$CONF.bak"
sed "s/YOUR-ADDRESS/$ADDRESS/g" "$HERE/nginx-site.conf" > "$CONF"
[ -n "$LINK" ] && ln -sf "$CONF" "$LINK"
if ! nginx -t 2>/tmp/ariadne-nginx-test.log; then
  echo "nginx did not accept the settings, so nothing was changed:"; cat /tmp/ariadne-nginx-test.log
  rm -f "$CONF" ${LINK:+"$LINK"}; [ -f "$CONF.bak" ] && mv "$CONF.bak" "$CONF"
  exit 1
fi
reload

echo "== 3/4 Checking that it answers"
printf 'ok' > /var/www/updates/ariadne/ok.txt
ANSWERED="no"
for _ in 1 2 3 4 5 6; do # nginx needs a moment to switch to the new settings
  if [ "$(curl -fsS -H "Host: $ADDRESS" http://127.0.0.1/ariadne/ok.txt 2>/dev/null || true)" = "ok" ]; then ANSWERED="yes"; break; fi
  sleep 1
done
if [ "$ANSWERED" = "yes" ]; then echo "The new website answers."; else echo "Warning: the new website did not answer on this server. Check: nginx -T | grep -n $ADDRESS"; fi
rm -f /var/www/updates/ariadne/ok.txt

if [ "$NOSSL" = "yes" ]; then
  echo "== 4/4 Skipped the certificate (--no-ssl)."
else
  echo "== 4/4 Getting the HTTPS certificate (Let's Encrypt)"
  if ! command -v certbot >/dev/null 2>&1; then
    echo "certbot is not installed. Installing it from the Ubuntu/Debian package source."
    apt-get update -y && apt-get install -y certbot python3-certbot-nginx
  fi
  certbot --nginx -d "$ADDRESS" --non-interactive --agree-tos --register-unsafely-without-email --redirect
  nginx -t && reload
fi

cat <<DONE

Done. Files placed in /var/www/updates/ariadne/ are now served at:
  https://$ADDRESS/ariadne/
Next, on your own computer:
  1. In src/shared/config.ts set  UPDATE_SERVER = 'https://$ADDRESS/ariadne/';
  2. After each release run:  bash tools/publish-vps.sh root@$ADDRESS
To remove this website again: delete $CONF${LINK:+ and $LINK}, then reload nginx.
DONE
