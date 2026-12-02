#!/usr/bin/env bash
# Re-take a few pictures only:  bash scripts/shoot-one.sh <scenario> <seed-scenario> id1,id2   (after a full shoot-all.sh run)
set -euo pipefail
cd "$(dirname "$0")/.."
W=/tmp/shots; d="$W/data-$1-again"; rm -rf "$d"
node $W/seed.cjs "$d" "$2" $W/priv.pem >/dev/null
( export ARIADNE_TEST_UPDATE_KEY=$W/pub.pem ARIADNE_DEMO_UPDATE_VERSION=1.1.0 ARIADNE_TEST_CARDS_OUT=$W/cards.pdf ARIADNE_TEST_BACKUP_DIR=$W/usb ARIADNE_DATA_DIR="$d" SHOOT_SCENARIO="$1" SHOOT_OUT=docs/raw SHOOT_ONLY="$3"
  xvfb-run -a node_modules/electron/dist/electron --no-sandbox scripts/shoot.cjs 2>&1 | grep -E "^shot |not found|failed|console error" | sed 's/{.*//' )
xvfb-run -a -s "-screen 0 4600x3600x24" node_modules/electron/dist/electron --no-sandbox scripts/annotate.cjs en docs/raw docs/images 2>&1 | grep -E "rror|missing" || true
