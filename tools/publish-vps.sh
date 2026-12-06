#!/usr/bin/env bash
# Puts a finished release on your own server, in a safe order: installers first, update.json LAST,
# so nobody is told about a version before its files are there.
#
#   bash tools/publish-vps.sh --from-github user@server     (recommended, works with a slow internet connection)
#   bash tools/publish-vps.sh user@server                   (uploads everything from your computer)
#
# --from-github: first attach the files of release/ and update.json to a GitHub release (tag v<version>) and make
# the repository public. Then the SERVER downloads the installers from GitHub at datacentre speed, and checks every
# file against the SHA-512 fingerprint in your signed update.json. Only the two tiny description files travel from
# your computer. Interrupted downloads continue where they stopped.
#
# Run  npm run update:sign -- --feed https://your-address/ariadne/  first, so update.json exists.
set -euo pipefail
cd "$(dirname "$0")/.."

FROM_GITHUB="no"
if [ "${1:-}" = "--from-github" ]; then FROM_GITHUB="yes"; shift; fi
TARGET="${1:?Usage: bash tools/publish-vps.sh [--from-github] user@your-server [remote-folder]}"
DIR="${2:-/var/www/updates/ariadne}"
[ -f update.json ] || { echo "update.json is missing. Run:  npm run update:sign -- --feed https://your-address/ariadne/ --note \"What is new\""; exit 1; }

# Test hooks (used by the automatic tests only): run on this computer instead of over ssh.
SSH_OPTS=(-o ServerAliveInterval=15 -o ServerAliveCountMax=8 -o ConnectTimeout=20)
remote() { if [ -n "${ARIADNE_TEST_LOCAL:-}" ]; then bash -s; else ssh "${SSH_OPTS[@]}" "$TARGET" bash -s; fi; }
upload() { if [ -n "${ARIADNE_TEST_LOCAL:-}" ]; then cp "$@" "$DIR/"; else scp "${SSH_OPTS[@]}" "$@" "$TARGET:$DIR/"; fi; }

shopt -s nullglob
YML=(release/latest*.yml)

if [ "$FROM_GITHUB" = "yes" ]; then
  # What the signed notice lists: the version and the installer file names.
  INFO="$(node -e '
    const fs = require("fs");
    const n = JSON.parse(JSON.parse(fs.readFileSync("update.json", "utf8")).payload);
    const cfg = fs.readFileSync("src/shared/config.ts", "utf8");
    const owner = /GITHUB_OWNER\s*=\s*\x27([^\x27]+)\x27/.exec(cfg)[1], repo = /GITHUB_REPO\s*=\s*\x27([^\x27]+)\x27/.exec(cfg)[1];
    if (!n.files || !n.files.length) { console.error("update.json has no installer fingerprints. Build first, then sign again."); process.exit(1); }
    console.log([n.latest_version, owner, repo, n.files.map((f) => f.name + "=" + f.sha512).join(" ")].join("|"));
  ')"
  VERSION="${INFO%%|*}"; REST="${INFO#*|}"; OWNER="${REST%%|*}"; REST="${REST#*|}"; REPO="${REST%%|*}"; FILES="${REST#*|}"
  BASE="${ARIADNE_DOWNLOAD_BASE:-https://github.com/$OWNER/$REPO/releases/download/v$VERSION}"
  echo "1/3 The server downloads version $VERSION from $BASE (and checks every file)"
  remote <<REMOTE
set -euo pipefail
mkdir -p "$DIR" && cd "$DIR"
for entry in $FILES; do
  name="\${entry%%=*}"; want="\${entry#*=}"
  for f in "\$name" "\$name.blockmap"; do
    if [ "\$f" = "\$name.blockmap" ]; then optional=yes; else optional=no; fi
    echo "  downloading \$f"
    if ! curl -fL --retry 8 --retry-delay 3 --connect-timeout 20 -C - -o "\$f.part" "$BASE/\$f"; then
      rm -f "\$f.part"
      if [ "\$optional" = "yes" ]; then echo "  (no \$f on the release, skipped)"; continue; fi
      echo "FAILED: could not download \$f. Is the release published and the repository public?"; exit 1
    fi
    mv "\$f.part" "\$f"
  done
  got="\$(openssl dgst -sha512 -binary "\$name" | base64 -w0)"
  if [ "\$got" != "\$want" ]; then rm -f "\$name"; echo "FAILED: \$name does not match the signed fingerprint. It was removed."; exit 1; fi
  echo "  \$name matches the signed fingerprint"
done
REMOTE
  echo "2/3 Uploading the small description files"
  [ ${#YML[@]} -gt 0 ] && upload "${YML[@]}"
else
  INSTALLERS=()
  for f in release/*.exe release/*.zip release/*.dmg release/*.AppImage release/*.deb release/*.blockmap; do
    case "$f" in *portable*) continue;; esac # the portable copy cannot update itself and is large; it lives on GitHub only
    INSTALLERS+=("$f")
  done
  [ ${#INSTALLERS[@]} -gt 0 ] || { echo "No installers found in release/. Build first:  npm run dist:win"; exit 1; }
  echo "1/3 Uploading ${#INSTALLERS[@]} installer file(s) (with a slow connection use --from-github instead)"
  upload "${INSTALLERS[@]}"
  echo "2/3 Uploading the description files"
  [ ${#YML[@]} -gt 0 ] && upload "${YML[@]}"
fi

echo "3/3 Publishing update.json"
upload update.json
echo "Done. Check it with:  npm run check:server"
