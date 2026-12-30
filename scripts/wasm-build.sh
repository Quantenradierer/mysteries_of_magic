#!/usr/bin/env bash
# wasm-pack build of mysteries-wasm with machine-independent paths: panic messages and
# debug strings no longer carry absolute registry paths, so sizes match across checkouts.
# Cargo already passes relative workspace paths (`crates/...`), so remapping only CARGO_HOME
# keeps RUSTFLAGS identical across worktrees and lets CoW-seeded `target/wasm32-unknown-unknown/wasm`
# reuse all compiled registry dependencies instead of rebuilding them per worktree.
# Usage: scripts/wasm-build.sh <out-dir under packages/client-web/src> [cargo args after --]
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$1"; shift
bin="$root/packages/client-web/src/$out/mysteries_wasm_bg.wasm"
js="$root/packages/client-web/src/$out/mysteries_wasm.js"
if [ -z "${MYSTERIES_WASM_FORCE:-}" ] && [ -f "$bin" ] && [ -f "$js" ]; then
  newer="$(find "$root/crates" "$root/data/core-content" "$root/Cargo.toml" "$root/Cargo.lock" "$root/scripts/wasm-build.sh" \
    -type f -not -path '*/target/*' -newer "$bin" -print -quit 2>/dev/null || true)"
  if [ -z "$newer" ]; then
    echo "wasm-build: $out is up to date (skipping)"
    exit 0
  fi
fi
remap="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo"
case " ${RUSTFLAGS:-} " in
  *" $remap "*) ;;
  *) export RUSTFLAGS="${RUSTFLAGS:-} $remap" ;;
esac
cd "$root"
if [ "$#" -gt 0 ]; then
  exec wasm-pack build crates/mysteries-wasm --target web --profile wasm --out-dir "../../packages/client-web/src/$out" -- "$@"
else
  exec wasm-pack build crates/mysteries-wasm --target web --profile wasm --out-dir "../../packages/client-web/src/$out"
fi
