#!/usr/bin/env bash
# Builds all 6 browser WASM packages (or only the stale ones) in parallel.
# Pre-warms shared workspace crates once in target/, reflinks target/ per package on CoW
# filesystems (btrfs/XFS) so Cargo has zero lock contention and zero duplicate crate builds,
# and runs wasm-pack (final LTO + wasm-bindgen + wasm-opt) concurrently across all packages.
# Falls back to sequential wasm-build.sh if CoW reflink is unavailable.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

pkgs=(
  "wasm|"
  "wasm-session|--features persist"
  "wasm-view|--features view"
  "wasm-ai|--features ai"
  "wasm-mods|--features mods"
  "wasm-editor|--features editor"
)

stale=()
if [ -n "${MYSTERIES_WASM_FORCE:-}" ]; then
  stale=("${pkgs[@]}")
else
  newest_src="$(find "$root/crates" "$root/data/core-content" "$root/Cargo.toml" "$root/Cargo.lock" \
    "$root/scripts/wasm-build.sh" "$root/scripts/wasm-all.sh" \
    -type f -not -path '*/target/*' -printf '%T@\n' 2>/dev/null | sort -nr | head -n 1 || true)"
  for entry in "${pkgs[@]}"; do
    out="${entry%%|*}"
    bin="$root/packages/client-web/src/$out/mysteries_wasm_bg.wasm"
    js="$root/packages/client-web/src/$out/mysteries_wasm.js"
    if [ ! -f "$bin" ] || [ ! -f "$js" ]; then
      stale+=("$entry")
    elif [ -n "$newest_src" ]; then
      bin_ts="$(stat -c '%Y.%N' "$bin" 2>/dev/null || stat -c '%Y' "$bin")"
      if awk -v s="$newest_src" -v b="$bin_ts" 'BEGIN { exit !(s > b) }'; then
        stale+=("$entry")
      fi
    fi
  done
fi

if [ "${#stale[@]}" -eq 0 ]; then
  echo "wasm-all: all ${#pkgs[@]} packages are up to date (skipping)"
  exit 0
fi

run_one() {
  local out="$1" args="$2"
  if [ -n "$args" ]; then
    # shellcheck disable=SC2086
    bash "$root/scripts/wasm-build.sh" "$out" $args
  else
    bash "$root/scripts/wasm-build.sh" "$out"
  fi
}

if [ "${#stale[@]}" -eq 1 ]; then
  entry="${stale[0]}"
  run_one "${entry%%|*}" "${entry#*|}"
  exit 0
fi

# Seed per-package target dirs from target/ via CoW reflink on first run so all ~400
# registry crates and proc-macros are reused without rebuilding, while each parallel
# wasm-pack job has its own CARGO_TARGET_DIR (zero lock contention or output collision).
reflink_target() {
  local out="$1"
  local tdir="$root/target/wasm-all/$out"
  if [ -d "$tdir/wasm32-unknown-unknown/wasm" ]; then
    return 0
  fi
  if [ ! -d "$root/target/wasm32-unknown-unknown/wasm" ]; then
    mkdir -p "$tdir"
    return 0
  fi
  rm -rf "$tdir"
  mkdir -p "$tdir/wasm32-unknown-unknown"
  cp -a --reflink=always "$root/target/wasm32-unknown-unknown/wasm" "$tdir/wasm32-unknown-unknown/wasm" || return 1
  if [ -d "$root/target/wasm" ]; then
    cp -a --reflink=always "$root/target/wasm" "$tdir/wasm" || return 1
  fi
  cp -a "$root/target/CACHEDIR.TAG" "$root/target/.rustc_info.json" "$tdir/" 2>/dev/null || true
  rm -f "$tdir/wasm32-unknown-unknown/wasm/.cargo-"* "$tdir/wasm/.cargo-"* 2>/dev/null || true
}

use_parallel=1
for entry in "${stale[@]}"; do
  out="${entry%%|*}"
  if ! reflink_target "$out" 2>/dev/null; then
    use_parallel=0
    rm -rf "$root/target/wasm-all"
    break
  fi
done

if [ "$use_parallel" -eq 0 ]; then
  echo "wasm-all: reflink unavailable, building sequentially..."
  for entry in "${stale[@]}"; do
    MYSTERIES_WASM_FORCE=1 run_one "${entry%%|*}" "${entry#*|}"
  done
  exit 0
fi

echo "wasm-all: building ${#stale[@]} WASM packages in parallel..."
pids=()
outs=()
logs=()
for entry in "${stale[@]}"; do
  out="${entry%%|*}"
  args="${entry#*|}"
  tdir="$root/target/wasm-all/$out"
  log="$tdir/build.log"
  outs+=("$out")
  logs+=("$log")
  (
    export CARGO_TARGET_DIR="$tdir"
    export MYSTERIES_WASM_FORCE=1
    run_one "$out" "$args"
  ) >"$log" 2>&1 &
  pids+=("$!")
done

failed=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then
    echo "wasm-all: [ok] ${outs[$i]}"
  else
    echo "wasm-all: [FAIL] ${outs[$i]}" >&2
    cat "${logs[$i]}" >&2
    failed=1
  fi
done

exit "$failed"
