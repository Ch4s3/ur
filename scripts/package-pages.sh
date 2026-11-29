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

assets=(core.wasm tool-icons.json NotoSans-Latin.ttf strata_font.OFL.txt)
modules=(camera.mjs city-save.mjs core.mjs details.mjs game-menu.mjs inspector.mjs render.mjs desktop-render.mjs desktop.wgsl sun-volumes.mjs webgl-render.mjs)
relocated=(desktop-ui.css details.css app.mjs toolbar.mjs)

# A cached entry page must load the matching modules, WASM and artwork.
packager=$(shasum -a 256 "${BASH_SOURCE[0]}" | cut -d ' ' -f1)
version=$(
    cd "$site"
    {
        printf '%s\n' "$packager"
        shasum -a 256 ur/index.html "${modules[@]/#/ur/}" "${relocated[@]/#/ur/}" "${assets[@]/#/.build/ur/}"
    } | shasum -a 256 | cut -c1-16
)
release="release-$version"
mkdir -p "$output/$release/assets"
for file in "${assets[@]}"; do
    cp "$site/.build/ur/$file" "$output/$release/assets/"
done
for file in "${modules[@]}"; do
    cp "$site/ur/$file" "$output/$release/"
done
for file in "${relocated[@]}"; do
    sed 's@\.\./\.build/ur/@./assets/@g' "$site/ur/$file" > "$output/$release/$file"
done
sed -e "s@\./desktop-ui\.css@./$release/desktop-ui.css@g" \
    -e "s@\./details\.css@./$release/details.css@g" \
    -e "s@\./app\.mjs@./$release/app.mjs@g" "$site/ur/index.html" > "$output/index.html"
touch "$output/.nojekyll"
