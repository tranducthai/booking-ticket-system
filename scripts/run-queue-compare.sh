#!/usr/bin/env bash
# Runs infra/k6/queue-compare.js against the running stack for ONE mode and prints a summary line set.
# usage: scripts/run-queue-compare.sh <label> <out.json>   (event-service must already run in the mode being measured)
set -e
cd "$(dirname "$0")/.."
LABEL=$1; OUT=$2
node scripts/make-load-test-data.mjs --users=1000 --stock=500 --out="$OUT.env.json" | tail -c 80
"/c/Program Files/k6/k6.exe" run --quiet -e TOKENS_FILE="$OUT.env.json" --summary-export "$OUT" infra/k6/queue-compare.js > "$OUT.txt" 2>&1 || true
echo "== $LABEL done: $OUT"
