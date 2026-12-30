#!/usr/bin/env bash
# Runs the post-`pnpm build` checks of `pnpm check:base` and `scripts/check-scoped.sh` (ts scope)
# in parallel without dropping any check. `pnpm build` just ran `tsc --noEmit` for `client-web`,
# so only the remaining packages need `typecheck` here; `client-web test:node` waits for
# `pnpm wasm:mapgen` (which produces `src/wasm-mapgen`), while all other independent checks run
# concurrently.
# Usage: scripts/check-after-build.sh [--with-scenarios-wasm32]
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

with_scenarios=no
for arg in "$@"; do
  case "$arg" in
    --with-scenarios-wasm32) with_scenarios=yes ;;
    *) echo "usage: scripts/check-after-build.sh [--with-scenarios-wasm32]" >&2; exit 2 ;;
  esac
done

tmp="$(mktemp -d "${TMPDIR:-/tmp}/check-after-build.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

names=()
pids=()
start_job() {
  local name="$1"; shift
  names+=("$name")
  (
    t0=$SECONDS
    rc=0
    "$@" >"$tmp/$name.log" 2>&1 || rc=$?
    printf '%d %d\n' "$rc" "$((SECONDS - t0))" >"$tmp/$name.status"
    exit "$rc"
  ) &
  pids+=("$!")
}

# Lane A: mapgen WASM build, then client-web Node/Vitest tests (mapgen-node.mjs reads src/wasm-mapgen).
start_job "wasm-mapgen+client-web-node" bash -c 'pnpm wasm:mapgen && pnpm --filter client-web test:node'

# Independent lanes: other workspace typecheck, scenarios wasm32 check, and the 6 non-WASM TS suites.
if [ "$with_scenarios" = yes ]; then
  start_job "scenarios-wasm32" cargo check -p mysteries-scenarios --target wasm32-unknown-unknown
fi
start_job "typecheck-packages" pnpm -r --filter '!client-web' typecheck
start_job "client-sdk-test" pnpm --filter client-sdk test
start_job "i18n-test" pnpm --filter i18n test
start_job "skins-placeholder-test" pnpm --filter skins-placeholder test
start_job "renderer-test" pnpm --filter renderer test
start_job "ui-test" pnpm --filter ui test
# T-834 (G-34): the editor suite was typechecked but never executed in the check gate.
start_job "editor-test" pnpm --filter editor test

failed=()
for i in "${!pids[@]}"; do
  name="${names[$i]}"
  rc=0
  wait "${pids[$i]}" || rc=$?
  secs=0
  if [ -f "$tmp/$name.status" ]; then
    read -r rc secs <"$tmp/$name.status"
  fi
  if [ "$rc" -eq 0 ]; then
    echo "PASS $name (${secs}s)"
  else
    echo "FAIL $name (${secs}s, exit $rc)"
    cat "$tmp/$name.log"
    failed+=("$name")
  fi
done

if [ "${#failed[@]}" -ne 0 ]; then
  echo "check-after-build: FAILED (${failed[*]})" >&2
  exit 1
fi
