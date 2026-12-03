#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --relink ) ]]; then
    echo 'Usage: web/ur/build.sh [--relink]' >&2
    exit 2
fi

# Ur's web game lives in web/ur; the shared browser runtime comes from Strata.
ur_root="$PWD"
web="$ur_root/web/ur"
strata="$(scripts/strata-browser-root.sh)"
# web.json reads Strata's runtime and font through web/.strata. The built site
# serves host.mjs and storage.mjs beside ur/, so link them there too for Node
# tests that import web/ur/*.mjs from the source tree.
ln -sfn "$strata" "$ur_root/web/.strata"
for runtime in host.mjs storage.mjs; do
    ln -sfn "$strata/browser/$runtime" "$ur_root/web/$runtime"
done

if [[ -n "${STRATA_UR_MARCH_HOME:-}" ]]; then
    STRATA_MARCH_HOME="$STRATA_UR_MARCH_HOME"
fi
if [[ -n "${STRATA_MARCH_HOME:-}" ]]; then
    source "$strata/scripts/env.sh"
fi
if [[ -n "${STRATA_WASM_CLANG:-}" ]]; then
    export MARCH_WASM_CLANG="$STRATA_WASM_CLANG"
fi
if ! command -v march >/dev/null || ! march --help 2>&1 | grep -- '--wasm-tracing-heap' >/dev/null; then
    echo 'Install a March compiler with --wasm-tracing-heap, or set STRATA_UR_MARCH_HOME.' >&2
    exit 1
fi

out="${STRATA_UR_BROWSER_OUT:-$ur_root/.march/browser-build}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
generated="$out/generated/ur"
if [[ "${1:-}" == --relink ]]; then
    if [[ ! -s "$out/core.march" || ! -s "$generated/browser_scene.march" ]]; then
        echo 'Build Ur once before relinking its browser bridge.' >&2
        exit 1
    fi
else
    # Select the shared game modules and a browser entry point.
    mkdir -p "$generated" "$out/game-lib" "$out/generated/strata"
    ln -sfn "$ur_root/lib/ur" "$out/game-lib/ur"
    ln -sfn "$strata/lib/strata" "$out/game-lib/strata"
    node "$web"/extract-scene.mjs "$ur_root/lib/ur/scene.march" "$generated/browser_scene.march"
    node "$web"/extract-details.mjs "$ur_root/lib/ur" "$generated"
    ln -sfn "$web/browser_details_text.march" "$out/generated/strata/browser_details_text.march"
    ln -sfn "$web/fixture.march" "$generated/browser_fixture.march"
    ln -sfn "$web/browser_build.march" "$generated/browser_build.march"
    ln -sfn "$web/browser_save.march" "$generated/browser_save.march"
    ln -sfn "$web/browser_inspector.march" "$generated/browser_inspector.march"
    ln -sfn "$web/browser_details_actions.march" "$generated/browser_details.march"
    cp "$web/ur_browser.march" "$out/core.march"
fi

export MARCH_LIB_PATH="$out/generated:$out/game-lib"
march --compile --target wasm32-unknown-unknown --wasm-tracing-heap --opt 2 \
    --ffi-c "$web"/bridge.c \
    --ffi-c "$web"/browser_details_ui.c \
    --ffi-c "$web"/browser_save_runtime.c \
    --ffi-c "$strata"/browser/native/arrays.c \
    --ffi-c "$strata"/native/strata_noise.c \
    --ffi-input "$strata"/browser/native/freestanding/math.h \
    --ffi-input "$strata"/native/FastNoiseLite.h \
    --ffi-link "-I$strata/browser/native/freestanding" \
    --ffi-link -DMARCH_WASM_ARRAY_RC \
    --ffi-link -DMARCH_WASM_HOST_MATH \
    --ffi-link -Dmarch_string_to_float=ur_unused_string_to_float \
    --ffi-link -Dmarch_float_to_string=ur_unused_float_to_string \
    --ffi-link -ffp-contract=off \
    --ffi-link -fwrapv \
    --ffi-link -Wl,--max-memory=268435456 \
    -o "$out/core.wasm" "$out/core.march"
node "$web"/export-tool-icons.mjs "$ur_root/lib/ur/tool_icons.march" "$out/tool-icons.json"
