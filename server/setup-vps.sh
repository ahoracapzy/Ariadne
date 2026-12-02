#!/usr/bin/env bash
# Sets up a small web server (Caddy) on your VPS that hands out Ariadne's update files over HTTPS.
# Caddy gets and renews the HTTPS certificate by itself. Works on Debian and Ubuntu.
#
# Before you run it: the address you choose (for example updates.yourdomain.com) must already point to this server
# (an "A record" at your domain provider). Then, on the server, as root:
#
#   bash setup-vps.sh updates.yourdomain.com [upload-user]
#
# upload-user is the account you will upload files with (default: the one that is logged in).
set -euo pipefail

ADDRESS="${1:?Usage: bash setup-vps.sh updates.yourdomain.com [upload-user]}"
UPLOADER="${2:-${SUDO_USER:-$(logname 2>/dev/null || echo root)}}"
[ "$(id -u)" -eq 0 ] || { echo "Please run this as root (or with sudo)."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"

echo "== 1/4 Installing Caddy (the official package) if it is not there yet"
if ! command -v caddy >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

echo "== 2/4 Making the folder for the update files"
mkdir -p /var/www/updates/ariadne
chown -R "$UPLOADER":"$UPLOADER" /var/www/updates
chmod -R u=rwX,go=rX /var/www/updates

echo "== 3/4 Writing the server settings for $ADDRESS"
sed "s/YOUR-ADDRESS/$ADDRESS/" "$HERE/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile

echo "== 4/4 Starting it"
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp && ufw allow 443/tcp
fi
systemctl enable caddy >/dev/null 2>&1 || true
systemctl restart caddy
sleep 2
systemctl is-active --quiet caddy && echo "Caddy is running." || { echo "Caddy did not start. Look at: journalctl -u caddy --no-pager | tail -30"; exit 1; }

cat <<DONE

Done. Files uploaded to /var/www/updates/ariadne/ are now served at:
  https://$ADDRESS/ariadne/
Next, on your own computer:
  1. In src/shared/config.ts set  UPDATE_SERVER = 'https://$ADDRESS/ariadne/';
  2. After each release run:  bash tools/publish-vps.sh $UPLOADER@$ADDRESS
DONE
