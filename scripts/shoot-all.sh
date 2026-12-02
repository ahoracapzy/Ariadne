#!/usr/bin/env bash
# Rebuilds every README picture with the real app, then draws the arrows.
#   bash scripts/shoot-all.sh          (needs: xvfb-run on Linux, pdftoppm from poppler; ~5 minutes)
# Steps: seed demo data -> screenshot each scenario -> make the PDFs -> find arrow positions -> annotate -> write the gallery
set -euo pipefail
cd "$(dirname "$0")/.."
W=/tmp/shots
rm -rf "$W" && mkdir -p "$W" docs/raw docs/images
rm -f docs/raw/*.png docs/raw/*.json docs/images/*.png
EL="node_modules/electron/dist/electron"
run() { if command -v xvfb-run >/dev/null; then xvfb-run -a "$EL" --no-sandbox "$@"; else "$EL" "$@"; fi; }
# the picture maker needs a screen bigger than its pictures
run_big() { if command -v xvfb-run >/dev/null; then xvfb-run -a -s "-screen 0 4600x3600x24" "$EL" --no-sandbox "$@"; else "$EL" "$@"; fi; }

npm run --silent build
node_modules/.bin/esbuild scripts/seed.ts --bundle --platform=node --format=cjs --outfile=$W/seed.cjs --log-level=error
node_modules/.bin/esbuild scripts/pdf-sample.ts --bundle --platform=node --format=cjs --external:electron --outfile=$W/pdf-sample.cjs --log-level=error

# a throwaway key, so the demo update notices are accepted by a development run
node -e "
const c=require('node:crypto'),f=require('node:fs');
const k=c.generateKeyPairSync('ed25519');
f.writeFileSync('$W/priv.pem',k.privateKey.export({type:'pkcs8',format:'pem'}));
f.writeFileSync('$W/pub.pem',k.publicKey.export({type:'spki',format:'pem'}));"

shoot() { # shoot-scenario seed-scenario [extra env as NAME=value ...]
  local name="$1" seed="$2"; shift 2
  local d="$W/data-$name"
  [ "$seed" = none ] || node $W/seed.cjs "$d" "$seed" $W/priv.pem >/dev/null
  mkdir -p "$d"
  echo "== $name"
  ( for kv in "$@"; do export "$kv"; done
    export ARIADNE_DATA_DIR="$d" SHOOT_SCENARIO="$name" SHOOT_OUT=docs/raw
    run scripts/shoot.cjs 2>&1 | grep -E "^shot |MISSING|not found|failed|no console errors|console error" | sed 's/{.*//' | tr '\n' ' ' ) || true
  echo
}
KEY="ARIADNE_TEST_UPDATE_KEY=$W/pub.pem"
shoot welcome none
shoot main main
shoot sections main
shoot stale stale
shoot locked locked
shoot required required "$KEY" ARIADNE_DEMO_UPDATE_VERSION=1.1.0
shoot remind remind "$KEY" ARIADNE_DEMO_UPDATE_VERSION=1.1.0
shoot update update "$KEY" ARIADNE_DEMO_UPDATE_VERSION=1.1.0
shoot secure secure ARIADNE_TEST_CARDS_OUT=$W/cards.pdf ARIADNE_TEST_BACKUP_DIR=$W/usb

echo "== PDF pages"
node $W/seed.cjs $W/data-pdf pdf >/dev/null
PDF_LANG=en run $W/pdf-sample.cjs $W/data-pdf/vault.json $W/sample.pdf 2>&1 | grep -E "pdf bytes|FAILED"
pdftoppm -r 192 -png $W/sample.pdf docs/raw/pdfpage 2>/dev/null
pdftoppm -r 192 -png -f 1 -l 1 $W/cards.pdf $W/cards 2>/dev/null && cp $W/cards-1.png docs/raw/pdfpage-cards.png
node scripts/pdf-rects.cjs $W/sample.pdf $W/cards.pdf

echo "== annotate"
run_big scripts/annotate.cjs en docs/raw docs/images 2>&1 | grep -E "annotated|rror|missing" | sed 's/annotated en //' | tr '\n' ' '
echo "== shrink the pictures (readable, about 5x smaller)"
for f in docs/images/*.png; do convert "$f" -resize 2400x -strip -colors 256 -define png:compression-level=9 "$f"; done
node scripts/make-gallery.cjs
echo; echo "Done. Pictures are in docs/images."
