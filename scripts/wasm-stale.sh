#!/usr/bin/env bash
# T-846: list the WASM packages under packages/client-web/src that are older than the Rust or
# Core content sources they were built from. Prints one package name per line (nothing when
# all are fresh) and exits 1 when any is stale. A missing package counts as stale.
# Usage: scripts/wasm-stale.sh        (the packages are the ones `pnpm dev` builds)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
pkgs=(wasm wasm-session wasm-view wasm-ai wasm-mods wasm-editor)
newest_src="$(find "$root/crates" "$root/data/core-content" "$root/Cargo.toml" "$root/Cargo.lock" \
  -type f -not -path '*/target/*' -printf '%T@\n' 2>/dev/null | sort -nr | head -n 1 || true)"
stale=0
for p in "${pkgs[@]}"; do
  bin="$root/packages/client-web/src/$p/mysteries_wasm_bg.wasm"
  if [ ! -f "$bin" ]; then
    echo "$p"; stale=1; continue
  fi
  if [ -n "$newest_src" ]; then
    bin_ts="$(stat -c '%Y.%N' "$bin" 2>/dev/null || stat -c '%Y' "$bin")"
    if awk -v s="$newest_src" -v b="$bin_ts" 'BEGIN { exit !(s > b) }'; then
      echo "$p"; stale=1
    fi
  fi
done
exit "$stale"
