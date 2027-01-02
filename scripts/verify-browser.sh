#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --long ) ]]; then
    echo 'Usage: scripts/verify-browser.sh [--long]' >&2
    exit 2
fi

logs="$PWD/.march/browser-verification"
mkdir -p "$logs"
ur_root="$PWD"
strata_root="$(scripts/strata-browser-root.sh)"
tests="$ur_root/web/ur"

run() {
    local name=$1
    shift
    if "$@" > "$logs/$name.log" 2>&1; then
        echo "$name passed"
    else
        echo "$name failed. See $logs/$name.log" >&2
        tail -n 18 "$logs/$name.log" >&2
        return 1
    fi
}

run wasm-build env STRATA_UR_BROWSER_OUT="$logs/wasm" "$tests/build.sh"

# Use the desktop compiler pin for native checks when one is supplied.
native_home="${UR_NATIVE_MARCH_HOME:-${STRATA_MARCH_HOME:-${STRATA_UR_MARCH_HOME:-}}}"
if [[ -n "$native_home" ]]; then
    STRATA_MARCH_HOME="$native_home"
    source "$strata_root/scripts/env.sh"
fi

build_headless() (
    local source_file=$1 name=$2
    # Isolate the simulation modules from the desktop application entry point.
    cd "$logs"
    mkdir -p headless-lib
    ln -sfn "$ur_root/lib/ur" headless-lib/ur
    ln -sfn "$strata_root/lib/strata" headless-lib/strata
    cp "$ur_root/$source_file" "$name.march"
    MARCH_LIB_PATH="$logs/headless-lib" march --compile --opt 1 -o "$logs/$name" \
        --ffi-c "$strata_root/native/strata_noise.c" --ffi-link -ffp-contract=off --ffi-link -fwrapv \
        "$name.march"
)
run native-commands-build build_headless test/command_test.march native-commands
run native-commands "$logs/native-commands"
run native-parity-build build_headless scripts/browser-parity.march native-parity
run native-emergency-fixtures-build build_headless scripts/browser-emergency-fixtures.march native-emergency-fixtures

fixtures="$logs/emergency-fixtures"
mkdir -p "$fixtures"
generate_emergency_fixtures() (
    cd "$fixtures" && "$logs/native-emergency-fixtures"
)
run native-emergency-fixtures generate_emergency_fixtures

wasm="$logs/wasm/core.wasm"
run controls node "$tests/test-controls.mjs"
run terrain node "$tests/test-terrain.mjs"
run flood-tools node "$tests/test-flood-tools.mjs"
run road-tools node "$tests/test-road-tools.mjs"
run lava-goals node "$tests/test-lava-goals.mjs"
run city-news node "$tests/test-city-news.mjs"
run save-preview node "$tests/test-save-preview.mjs"
run command-abi node "$tests/test-command-abi.mjs" "$wasm"
run inspector node "$tests/test-inspector.mjs" "$wasm" "$logs/native-commands.log"
run truck node "$tests/test-truck.mjs" "$wasm"
run citizen node "$tests/test-citizen.mjs" "$wasm"
run utility node "$tests/test-utility.mjs" "$wasm"
run demos node "$tests/test-demos.mjs" "$wasm"
run emergencies node "$tests/test-emergencies.mjs" "$wasm" "$fixtures"
for check in build details session goals zones scene water weather memory road-chain; do
    run "$check" node "$tests/test-$check.mjs" "$wasm"
done
run parity node "$tests/test-parity.mjs" "$wasm" "$logs/native-parity" "$@"
