#!/usr/bin/env bash
# Uploads a finished release to your own server, in a safe order:
#   installers first, then the small description files, and update.json LAST,
#   so nobody is told about a version before its files are really there.
#
#   bash tools/publish-vps.sh user@updates.yourdomain.com [remote-folder]
#
# Needs "scp" (it comes with Git Bash). Run  npm run update:sign -- --feed ...  first, so update.json exists.
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:?Usage: bash tools/publish-vps.sh user@updates.yourdomain.com [remote-folder]}"
DIR="${2:-/var/www/updates/ariadne}"
[ -f update.json ] || { echo "update.json is missing. Run:  npm run update:sign -- --feed https://updates.yourdomain.com/ariadne/ --note \"What is new\""; exit 1; }
command -v scp >/dev/null 2>&1 || { echo "scp was not found. Use WinSCP or pscp instead (see docs/VPS.md)."; exit 1; }

shopt -s nullglob
INSTALLERS=(release/*.exe release/*.zip release/*.dmg release/*.AppImage release/*.deb release/*.blockmap)
YML=(release/latest*.yml)
[ ${#INSTALLERS[@]} -gt 0 ] || { echo "No installers found in release/. Build first:  npm run dist:win"; exit 1; }

echo "1/3 Uploading ${#INSTALLERS[@]} installer file(s)"
scp "${INSTALLERS[@]}" "$TARGET:$DIR/"
echo "2/3 Uploading the description files"
[ ${#YML[@]} -gt 0 ] && scp "${YML[@]}" "$TARGET:$DIR/"
echo "3/3 Publishing update.json"
scp update.json "$TARGET:$DIR/update.json"
echo "Done. Check it with:  npm run check:server"
