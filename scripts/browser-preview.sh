#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --build-only ) ]]; then
    echo 'Usage: scripts/browser-preview.sh [--build-only]' >&2
    exit 2
fi

strata="$(scripts/strata-browser-root.sh)"
build="${UR_BROWSER_BUILD:-$PWD/.march/browser-preview/build}"
site="${UR_BROWSER_DIST:-$PWD/dist}"
if [[ "$build" != /* ]]; then
    build="$PWD/$build"
fi

STRATA_UR_HOME="$PWD" STRATA_UR_BROWSER_OUT="$build" "$strata/browser/ur/build.sh"
node "$strata/browser/web.mjs" "$strata/browser/ur/web.json" "$build" "$site"
if [[ "${1:-}" != --build-only ]]; then
    port="${UR_BROWSER_PORT:-8765}"
    echo "Ur browser preview: http://127.0.0.1:$port/"
    exec python3 -m http.server "$port" --bind 127.0.0.1 --directory "$site"
fi
