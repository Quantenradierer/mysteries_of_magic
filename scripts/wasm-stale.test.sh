#!/usr/bin/env bash
# Script test for wasm-stale.sh (T-846): stale when a source is newer than a package, fresh after.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/scripts" "$tmp/crates/x" "$tmp/data/core-content"
cp "$root/scripts/wasm-stale.sh" "$tmp/scripts/"
for p in wasm wasm-session wasm-view wasm-ai wasm-mods wasm-editor; do
  mkdir -p "$tmp/packages/client-web/src/$p"; touch -d '2020-01-01' "$tmp/packages/client-web/src/$p/mysteries_wasm_bg.wasm"
done
touch -d '2019-01-01' "$tmp/crates/x/lib.rs"
out="$(bash "$tmp/scripts/wasm-stale.sh")" || { echo "FAIL: fresh tree reported stale"; exit 1; }
[ -z "$out" ] || { echo "FAIL: output on fresh tree: $out"; exit 1; }
touch -d '2021-01-01' "$tmp/packages/client-web/src/wasm/mysteries_wasm_bg.wasm"
touch -d '2020-06-01' "$tmp/crates/x/lib.rs"
if out="$(bash "$tmp/scripts/wasm-stale.sh")"; then echo "FAIL: stale tree exited 0"; exit 1; fi
echo "$out" | grep -qx wasm-session || { echo "FAIL: wasm-session not listed"; exit 1; }
echo "$out" | grep -qx wasm && { echo "FAIL: fresh wasm listed"; exit 1; }
rm "$tmp/packages/client-web/src/wasm-ai/mysteries_wasm_bg.wasm"
{ bash "$tmp/scripts/wasm-stale.sh" || true; } | grep -qx wasm-ai || { echo "FAIL: missing package not listed"; exit 1; }
echo "wasm-stale.test.sh: ok"
