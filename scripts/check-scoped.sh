#!/usr/bin/env bash
# Runs the checks for the branch's scope (T-169). See scripts/check-scope.sh.
#   docs: conflict-marker check and the ticket index check (T-184).
#   ts:   the non-Rust steps of pnpm check:base (Rust fmt, clippy and cargo test are skipped).
#   rust: the workspace Rust steps of pnpm check (fmt, clippy, cargo test, which includes the
#         content validation in mysteries-mod's tests, and the mysteries-scenarios WASM check). The mysteries-wasm feature builds, bindings, WASM builds, size
#         budget, TypeScript tests and e2e are skipped: no file they read changed.
#   full: pnpm check:base (pnpm check without its size check and browser group).
# The browser group (pnpm check:browser: client-web's Playwright tests and the agent-mcp tests)
# runs after the ts and full steps only when `check-scope.sh --browser` says yes.
# The WASM size check (client-web size:wasm, fixed ceilings, design) runs after the ts and full
# steps only when `check-scope.sh --wasm` says yes (mysteries-wasm, mysteries-core or a WASM build input changed).
# pnpm check (check:base, size:wasm, then check:browser) still runs everything on main.
# It runs Chromium only (pnpm check:browser:fast, T-188); pnpm check (check:base, then
# check:browser with every Playwright project) still runs everything on main.
# Each case is one && chain, so its status is the script's: under set -e a failure inside a chain
# does not stop the script, and a later command would hide it.
# cargo deny check is still run separately on ts, rust and full branches.
set -euo pipefail

cd "$(dirname "$0")/.."
scope="$(bash scripts/check-scope.sh)"
browser="$(bash scripts/check-scope.sh --browser)"
wasm="$(bash scripts/check-scope.sh --wasm)"
echo "check-scoped: scope $scope, browser tests $browser, wasm size $wasm"

browser_group() {
  if [ "$browser" = yes ]; then
    if [ "$scope" = ts ] && [ -x target/debug/mysteries-server ]; then
      MYSTERIES_PREBUILT_WEB_DIST=1 MYSTERIES_SKIP_SERVER_BUILD=1 pnpm check:browser:fast
    else
      MYSTERIES_PREBUILT_WEB_DIST=1 pnpm check:browser:fast
    fi
  else
    echo "check-scoped: browser group skipped (no file it tests changed; pnpm check on main runs it)"
  fi
}

wasm_size() {
  if [ "$wasm" = yes ]; then
    pnpm --filter client-web size:wasm
  else
    echo "check-scoped: wasm size check skipped (no WASM input changed; pnpm check on main runs it)"
  fi
}

case "$scope" in
  docs)
    bash scripts/check-no-conflict-markers.sh
    ;;
  ts)
    types_cmd="pnpm types:check"
    if [ -z "$(git diff --name-only main...HEAD -- packages/client-sdk/generated 2>/dev/null || true)" ]; then
      echo "check-scoped: types:check skipped (ts scope, no bindings changed)"
      types_cmd="true"
    fi
    bash scripts/check-no-conflict-markers.sh && bash scripts/check-no-is-human.sh && $types_cmd && pnpm build && bash scripts/check-after-build.sh && wasm_size && browser_group
    ;;
  rust)
    bash scripts/check-no-conflict-markers.sh && cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && bash scripts/check-no-is-human.sh && bash scripts/cargo-test.sh --workspace && cargo check -p mysteries-scenarios --target wasm32-unknown-unknown
    ;;
  full)
    pnpm check:base && wasm_size && browser_group
    ;;
esac
