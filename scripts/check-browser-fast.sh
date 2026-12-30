#!/usr/bin/env bash
# Fast Chromium + agent-mcp browser gate (runs Playwright Chromium specs in parallel with agent-mcp).
# Used by `pnpm check:browser:fast`; full `pnpm check:browser` runs all browser projects + benchmarks.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if [ "${MYSTERIES_SKIP_SERVER_BUILD:-}" != 1 ] || [ ! -x "$root/target/debug/mysteries-server" ]; then
  cargo build -q -p mysteries-server
fi

tmp="$(mktemp -d "${TMPDIR:-/tmp}/check-browser-fast.XXXXXX")"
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

start_job "e2e-chromium" pnpm --filter client-web test:e2e:fast
start_job "agent-mcp" pnpm --filter agent-mcp test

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
  echo "check-browser-fast: FAILED (${failed[*]})" >&2
  exit 1
fi
