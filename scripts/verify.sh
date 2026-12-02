#!/usr/bin/env bash
# One command that checks everything locally, so GitHub only has to run once at release time.
#   bash scripts/verify.sh          (or: npm run verify)
# 1. types   2. unit tests   3. build   4. the real app is started and clicked through (two launches)
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

step "1/4 Type check"
npm run --silent typecheck

step "2/4 Unit tests"
npm test --silent

step "3/4 Build"
npm run --silent build

step "4/4 Real app, end to end (about 2 minutes)"
DATA="$(mktemp -d)"
trap 'rm -rf "$DATA"' EXIT
# On Windows (Git Bash) Electron needs a Windows-style path.
if command -v cygpath >/dev/null 2>&1; then DATA="$(cygpath -w "$DATA")"; fi

run_electron() {
  if command -v xvfb-run >/dev/null 2>&1; then
    xvfb-run -a npx electron --no-sandbox "$@"
  else
    npx electron "$@"
  fi
}

for phase in 1 2; do
  echo "-- launch $phase of 2"
  OUT="$(SMOKE_PHASE=$phase ARIADNE_DATA_DIR="$DATA" run_electron scripts/smoke.cjs 2>&1 || true)"
  echo "$OUT" | grep -E "^(PASS|FAIL|ALL PASSED|SOME FAILED)" || true
  echo "$OUT" | grep -q "ALL PASSED" || { echo "The real-app check failed in launch $phase."; echo "$OUT" | tail -30; exit 1; }
done

echo "-- update screen (pretend download)"
UPD="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then UPD="$(cygpath -w "$UPD")"; fi
OUT="$(ARIADNE_DATA_DIR="$UPD" run_electron scripts/smoke-update.cjs 2>&1 || true)"
echo "$OUT" | grep -E "^(PASS|FAIL|ALL PASSED)" || true
echo "$OUT" | grep -q "ALL PASSED" || { echo "The update-screen check failed."; echo "$OUT" | tail -30; exit 1; }

echo "-- update rules (reminder box, update-required screen)"
for gp in 1 2; do
  GATE="$(mktemp -d)"
  if command -v cygpath >/dev/null 2>&1; then GATE="$(cygpath -w "$GATE")"; fi
  OUT="$(SMOKE_GATE_PHASE=$gp ARIADNE_DATA_DIR="$GATE" run_electron scripts/smoke-gate.cjs 2>&1 || true)"
  echo "$OUT" | grep -E "^(PASS|FAIL|ALL PASSED)" || true
  echo "$OUT" | grep -q "ALL PASSED" || { echo "The update-rules check failed (part $gp)."; echo "$OUT" | tail -30; exit 1; }
done

echo "-- newer features (dates, legacy, copies, key cards, PDF)"
FEAT="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then FEAT="$(cygpath -w "$FEAT")"; fi
OUT="$(ARIADNE_DATA_DIR="$FEAT" run_electron scripts/smoke-features.cjs 2>&1 || true)"
echo "$OUT" | grep -E "^(PASS|FAIL|ALL PASSED)" || true
echo "$OUT" | grep -q "ALL PASSED" || { echo "The features check failed."; echo "$OUT" | tail -30; exit 1; }

printf '\n\033[32mEverything passed. Safe to commit and push.\033[0m\n'
