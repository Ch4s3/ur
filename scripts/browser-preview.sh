#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --build-only ) ]]; then
    echo 'Usage: scripts/browser-preview.sh [--build-only]' >&2
    exit 2
fi

strata="$(cd ../strata && pwd)"
preview="$PWD/.march/browser-preview"
site="$preview/site"
mkdir -p "$site/ur" "$site/.build/ur"

STRATA_UR_HOME="$PWD" STRATA_UR_BROWSER_OUT="$preview/build" \
    "$strata/browser/ur/build.sh"

cp "$preview/build/"{core.wasm,tool-icons.json} "$site/.build/ur/"
cp "$strata/test/fonts/NotoSans-Latin.ttf" "$strata/native/strata_font.OFL.txt" "$site/.build/ur/"
cp "$strata/browser/ur/"{index.html,desktop-ui.css,details.css,details.mjs,app.mjs,camera.mjs,city-save.mjs,core.mjs,game-menu.mjs,inspector.mjs,render.mjs,desktop-render.mjs,desktop.wgsl,sun-volumes.mjs,toolbar.mjs,webgl-render.mjs} "$site/ur/"
if [[ "${1:-}" != --build-only ]]; then
    port="${UR_BROWSER_PORT:-8765}"
    echo "Ur browser preview: http://127.0.0.1:$port/ur/"
    exec python3 -m http.server "$port" --bind 127.0.0.1 --directory "$site"
fi
