#!/usr/bin/env bash
set -euo pipefail

ur_root="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -n "${STRATA_WEB_ROOT:-}" ]]; then
    strata="$(cd "$STRATA_WEB_ROOT" && pwd)"
    if [[ ! -f "$strata/browser/web.mjs" || ! -f "$strata/browser/host.mjs" ]]; then
        echo 'STRATA_WEB_ROOT must point to a Strata checkout with the browser runtime.' >&2
        exit 1
    fi
    printf '%s\n' "$strata"
    exit 0
fi

revision="$(cat "$ur_root/scripts/strata-web-revision")"
if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]]; then
    echo 'The Strata web revision must be a full Git commit ID.' >&2
    exit 1
fi
cache="$ur_root/.march/web-deps"
strata="$cache/$revision"
if [[ ! -d "$strata/.git" ]]; then
    mkdir -p "$cache"
    incoming="$(mktemp -d "$cache/.strata.XXXXXX")"
    trap 'rm -rf "$incoming"' EXIT
    git -C "$incoming" init --quiet
    git -C "$incoming" fetch --quiet --depth 1 https://github.com/Strata-Engine/Strata.git "$revision"
    git -C "$incoming" checkout --quiet --detach FETCH_HEAD
    node -e '
      const { renameSync } = require("node:fs");
      try { renameSync(process.argv[1], process.argv[2]); }
      catch (error) { if (!["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error; }
    ' "$incoming" "$strata"
fi
test "$(git -C "$strata" rev-parse HEAD)" = "$revision"
printf '%s\n' "$strata"
