#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
    echo 'Usage: scripts/package-pages.sh <browser-preview-site> <empty-output-directory>' >&2
    exit 2
fi

site=$1
output=$2
mkdir -p "$output"
if [[ -n "$(ls -A "$output")" ]]; then
    echo 'Choose an empty output directory for the Pages build.' >&2
    exit 2
fi

mkdir "$output/assets"
cp "$site/.build/ur/"{core.wasm,tool-icons.json} "$output/assets/"
cp "$site/ur/"{index.html,camera.mjs,city-save.mjs,core.mjs,inspector.mjs,render.mjs,desktop-render.mjs,desktop.wgsl,sun-volumes.mjs} "$output/"

# Pages opens the game at the repository root. Keep asset URLs relative to it.
for file in app.mjs toolbar.mjs; do
    sed 's@\.\./\.build/ur/@./assets/@g' "$site/ur/$file" > "$output/$file"
done
touch "$output/.nojekyll"
