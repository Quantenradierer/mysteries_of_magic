#!/usr/bin/env bash
# Copies up-to-date WASM bundles and mysteries-server from main checkout into a worktree via CoW
# reflink (instant on btrfs/XFS) when the worktree's Rust/content inputs match main's HEAD.
# Usage: scripts/seed-worktree-artifacts.sh <main-root> <worktree>
set -euo pipefail

root="${1:?usage: scripts/seed-worktree-artifacts.sh <main-root> <worktree>}"
wt="${2:?usage: scripts/seed-worktree-artifacts.sh <main-root> <worktree>}"

head_sha="$(git -C "$root" rev-parse HEAD)"
inputs=(crates data/core-content Cargo.toml Cargo.lock scripts/wasm-build.sh)

# Never seed if the worktree or main checkout modified any Rust/content/WASM build input.
if ! git -C "$wt" diff --quiet "$head_sha" -- "${inputs[@]}" 2>/dev/null; then
  exit 0
fi
if [ -n "$(git -C "$wt" status --porcelain -- "${inputs[@]}" 2>/dev/null)" ]; then
  exit 0
fi
if [ -n "$(git -C "$root" status --porcelain -- "${inputs[@]}" 2>/dev/null)" ]; then
  exit 0
fi

wasm_pkgs=(wasm wasm-session wasm-view wasm-ai wasm-mods wasm-editor wasm-mapgen)
seeded_wasm=0
for pkg in "${wasm_pkgs[@]}"; do
  src="$root/packages/client-web/src/$pkg"
  dst="$wt/packages/client-web/src/$pkg"
  src_bin="$src/mysteries_wasm_bg.wasm"
  src_js="$src/mysteries_wasm.js"
  [ -f "$src_bin" ] && [ -f "$src_js" ] || continue

  # Ensure main's bundle itself isn't stale relative to main's sources.
  stale_src="$(find "$root/crates" "$root/data/core-content" "$root/Cargo.toml" "$root/Cargo.lock" "$root/scripts/wasm-build.sh" \
    -type f -not -path '*/target/*' -newer "$src_bin" -print -quit 2>/dev/null || true)"
  [ -z "$stale_src" ] || continue

  dst_bin="$dst/mysteries_wasm_bg.wasm"
  dst_js="$dst/mysteries_wasm.js"
  if [ -f "$dst_bin" ] && [ -f "$dst_js" ]; then
    stale_dst="$(find "$wt/crates" "$wt/data/core-content" "$wt/Cargo.toml" "$wt/Cargo.lock" "$wt/scripts/wasm-build.sh" \
      -type f -not -path '*/target/*' -newer "$dst_bin" -print -quit 2>/dev/null || true)"
    [ -n "$stale_dst" ] || continue
  fi

  mkdir -p "$wt/packages/client-web/src"
  rm -rf "$dst"
  cp -a --reflink=auto "$src" "$dst"
  # Newly checked-out worktree files have newer mtimes than main's WASM; bump bundle timestamps
  # after verifying exact git identity so wasm-build.sh and wasm-stale.sh see them as fresh.
  touch "$dst_bin" "$dst_js"
  seeded_wasm=$((seeded_wasm + 1))
done

seeded_server=0
srv_src="$root/target/debug/mysteries-server"
srv_dst="$wt/target/debug/mysteries-server"
if [ -x "$srv_src" ] && [ ! -e "$srv_dst" ]; then
  stale_srv="$(find "$root/crates" "$root/Cargo.toml" "$root/Cargo.lock" \
    -type f -not -path '*/target/*' -newer "$srv_src" -print -quit 2>/dev/null || true)"
  if [ -z "$stale_srv" ]; then
    mkdir -p "$wt/target/debug"
    cp -a --reflink=auto "$srv_src" "$srv_dst"
    seeded_server=1
  fi
fi

if [ "$seeded_wasm" -gt 0 ] || [ "$seeded_server" -gt 0 ]; then
  echo "seed-worktree-artifacts: seeded $seeded_wasm WASM bundle(s) and $seeded_server server binary into $wt"
fi
