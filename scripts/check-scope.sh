#!/usr/bin/env bash
# Prints the check scope of a branch: docs, ts, rust or full (T-169; rust scope: docs/build-speed.md).
#   docs: every changed file is under docs/ or is a *.md file (outside the Rust/data paths).
#   ts:   no Rust, data or fixture paths; every other file is under packages/ (or docs, *.md).
#   rust: every changed file is Rust-only test code or content that no browser, WASM or
#         TypeScript step reads: data/core-content/, crates/mysteries-scenarios/, crates/mysteries-mod/,
#         or a crate's tests/ directory (not mysteries-wasm's), plus docs and *.md.
#   full: anything else, including any other file under crates/, data/, fixtures/, Cargo.*,
#         rust-toolchain.toml, deny.toml, scripts/, or root configuration, and any branch that
#         mixes ts and rust paths.
# An empty change set prints docs.
# With --browser it prints instead whether the branch needs the browser group: the
# real-browser tests (client-web test:e2e) and the headless agent-mcp tests (driven over stdio):
#   yes: some changed file (not *.md) is in what those tests run: the client packages
#        (client-web, client-sdk, renderer, ui, i18n, skins, agent-mcp), the crates of the WASM core, the
#        server and the save format (mysteries-wasm, mysteries-core, mysteries-session, mysteries-server, mysteries-persist,
#        mysteries-std), fixtures/, or the build inputs (lockfiles, toolchain, root package files,
#        scripts/wasm-build.sh, scripts/ports.mjs, .cargo/).
#   no:  anything else. The full check on main (pnpm check) always runs them.
# With --wasm it prints instead whether the branch needs the WASM size check:
#   yes: some changed file (not *.md) is in mysteries-wasm or mysteries-core, or is a WASM build input
#        (scripts/wasm-build.sh, packages/client-web/scripts/wasm-size.mjs, the budget file,
#        root Cargo.toml (the wasm profile), Cargo.lock, rust-toolchain.toml, .cargo/).
#   no:  anything else. The full check on main (pnpm check) always runs it, at gates.
# Usage: scripts/check-scope.sh [--browser|--wasm]           (changed files: git diff --name-only main...HEAD)
#        scripts/check-scope.sh [--browser|--wasm] --stdin   (changed files, one per line, read from stdin)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"

stdin=no
browser_mode=no
wasm_mode=no
for arg in "$@"; do
  case "$arg" in
    --stdin) stdin=yes ;;
    --browser) browser_mode=yes ;;
    --wasm) wasm_mode=yes ;;
    *) echo "check-scope: unknown argument $arg" >&2; exit 2 ;;
  esac
done

if [ "$stdin" = yes ]; then
  paths=$(cat)
else
  paths=$(git -C "$root" diff --name-only main...HEAD)
fi

if [ "$browser_mode" = yes ]; then
  browser=no
  while IFS= read -r path; do
    case "$path" in
      *.md) ;;
      packages/client-web/*|packages/client-sdk/*|packages/renderer/*|packages/ui/*|packages/editor/*|packages/i18n/*|packages/skins/*|packages/agent-mcp/*|\
      crates/mysteries-wasm/*|crates/mysteries-core/*|crates/mysteries-session/*|crates/mysteries-server/*|crates/mysteries-persist/*|crates/mysteries-std/*|\
      fixtures/*|Cargo.toml|Cargo.lock|rust-toolchain.toml|.cargo/*|package.json|pnpm-lock.yaml|pnpm-workspace.yaml|\
      scripts/wasm-build.sh|scripts/ports.mjs)
        browser=yes; break ;;
    esac
  done <<<"$paths"
  echo "$browser"
  exit 0
fi

if [ "$wasm_mode" = yes ]; then
  wasm=no
  while IFS= read -r path; do
    case "$path" in
      *.md) ;;
      crates/mysteries-wasm/*|crates/mysteries-core/*|scripts/wasm-build.sh|packages/client-web/scripts/wasm-size.mjs|\
      packages/client-web/wasm-size-budget.json|Cargo.toml|Cargo.lock|rust-toolchain.toml|.cargo/*)
        wasm=yes; break ;;
    esac
  done <<<"$paths"
  echo "$wasm"
  exit 0
fi

ts=no
rust=no
full=no
while IFS= read -r path; do
  [ -n "$path" ] || continue
  case "$path" in
    crates/mysteries-wasm/*|*/Cargo.toml|*/build.rs)
      full=yes; break ;;
    data/core-content/*|crates/mysteries-scenarios/*|crates/mysteries-mod/*|crates/*/tests/*)
      rust=yes; continue ;;
    crates/*|data/*|fixtures/*|Cargo.toml|*/Cargo.toml|Cargo.lock|rust-toolchain.toml|deny.toml)
      full=yes; break ;;
  esac
  case "$path" in
    docs/*|*.md) ;;
    packages/*) ts=yes ;;
    *) full=yes; break ;;
  esac
done <<<"$paths"

if [ "$full" = yes ] || { [ "$ts" = yes ] && [ "$rust" = yes ]; }; then
  echo full
elif [ "$rust" = yes ]; then
  echo rust
elif [ "$ts" = yes ]; then
  echo ts
else
  echo docs
fi
