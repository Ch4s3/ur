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
strata_root="$(cd ../strata && pwd)"
tests="$strata_root/browser/ur"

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

run wasm-build env STRATA_UR_HOME="$ur_root" STRATA_UR_BROWSER_OUT="$logs/wasm" "$tests/build.sh"

# The browser toolchain can move ahead of the desktop compiler pin.
if [[ -n "${UR_NATIVE_MARCH_HOME:-}" ]]; then
    STRATA_MARCH_HOME="$UR_NATIVE_MARCH_HOME"
fi
source ../strata/scripts/env.sh
run native-commands forge test --release test/command_test.march

build_native_parity() (
    # Isolate the simulation modules from the desktop application entry point.
    cd "$logs" &&
    mkdir -p headless-lib &&
    ln -sfn "$ur_root/lib/ur" headless-lib/ur &&
    ln -sfn "$strata_root/lib/strata" headless-lib/strata &&
    cp "$ur_root/scripts/browser-parity.march" native-parity.march &&
    MARCH_LIB_PATH="$logs/headless-lib" march --compile --opt 1 -o "$logs/native-parity" \
        --ffi-c "$strata_root/native/strata_noise.c" --ffi-link -ffp-contract=off --ffi-link -fwrapv \
        native-parity.march
)
run native-parity-build build_native_parity

wasm="$logs/wasm/core.wasm"
run command-abi node "$tests/test-command-abi.mjs" "$wasm"
run inspector node "$tests/test-inspector.mjs" "$wasm" "$logs/native-commands.log"
for check in build session scene memory; do
    run "$check" node "$tests/test-$check.mjs" "$wasm"
done
run parity node "$tests/test-parity.mjs" "$wasm" "$logs/native-parity" "$@"
