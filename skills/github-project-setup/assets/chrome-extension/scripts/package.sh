#!/usr/bin/env bash
# Zips the built extension. The build writes dist/{{PROJECT_NAME}}/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT/dist/{{PROJECT_NAME}}"
OUT="$ROOT/dist/{{PROJECT_NAME}}.zip"

test -f "$DIST_DIR/manifest.json"
rm -f "$OUT"
(cd "$DIST_DIR" && zip -rq "$OUT" .)
echo "Created $OUT"
