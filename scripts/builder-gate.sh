#!/usr/bin/env bash
# The builder gate: the check a builder runs as its LAST step, in its worktree, after committing
# (CLAUDE.md Workflow; audit S1). It catches the cross-crate breakages that targeted
# `cargo test -p <crate>` runs miss and that used to turn main red after batch merges: consumers
# of a changed crate (mysteries-scenarios, the mysteries-wasm feature sets with the save corpus and the
# golden replay), stale generated bindings or SDK builders, unformatted code, fixtures hidden by
# .gitignore, and a carried ticket-index change. About 90 s on a seeded worktree
# (docs/build-speed.md). It does not replace the orchestrator's check on main: no browser e2e,
# no agent-mcp, no WASM builds or size check, no cargo deny.
#
# Usage: scripts/builder-gate.sh [--quick|--full]
#   default  the scope decides (scripts/check-scope.sh over the branch's commits and any
#            uncommitted or untracked files): docs or ts -> quick, rust -> rust, full -> full.
#   --quick  quick steps only; refused (scope's steps run) when the scope is rust or full.
#   --full   full steps whatever the scope.
# Steps, each printing one line `PASS|FAIL|SKIP <step> (<seconds>s)`:
#   always: clean (nothing uncommitted or untracked: merge-ticket.sh needs a clean worktree),
#           conflict-markers, ignored-files (no gitignored file outside build output, e.g. a new
#           fixtures/*.myst: it would be lost with the worktree), ticket-index (the branch leaves
#           docs/tickets/README.md alone; the orchestrator regenerates it at merge; the
#           `ticket-index.mjs --check` step is skipped on purpose).
#   quick (ts): typecheck of the TypeScript packages (client-web always; without WASM outputs only the
#           missing wasm-session/wasm-view/wasm-mods/wasm-editor/wasm-ai module errors, TS2307, are ignored),
#           tests of the touched packages (client-web: Vitest only, test:node needs WASM builds).
#   rust:   fmt, no-is-human, clippy (workspace), rust-tests (scripts/cargo-test.sh --workspace;
#           includes mysteries-mod's tests), scenarios-wasm32 (cargo check of mysteries-scenarios). Matches
#           scripts/check-scoped.sh's rust scope: skips mysteries-wasm, bindings, sdk and i18n-lint.
#   full:   rust steps plus ts-typecheck (when a packages/ file changed), clippy of the four
#           mysteries-wasm feature sets, the mysteries-wasm persist (incl. session and the save corpus) and
#           mapgen test sets, bindings (scripts/types.sh must leave packages/client-sdk/generated
#           as it was), sdk (client-sdk typecheck + test), and i18n-lint. Independent Node/TS
#           steps run concurrently with the Cargo steps and finish before `bindings`.
# Every step runs even after a failure; the exit status is 1 if any step failed.
# Logs: $BUILDER_GATE_LOGS (default target/builder-gate/); a failing step prints its last 30 lines.
set -uo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

mode=auto
for arg in "$@"; do
  case "$arg" in
    --quick) mode=quick ;;
    --full) mode=full ;;
    *) echo "usage: scripts/builder-gate.sh [--quick|--full]" >&2; exit 2 ;;
  esac
done

logs="${BUILDER_GATE_LOGS:-$root/target/builder-gate}"
mkdir -p "$logs"

# Build output and local tool state that may sit untracked or ignored in a worktree or the main
# checkout (same list as merge-ticket.sh): build artifacts (target/, node_modules/, dist/, pkg/,
# the wasm outputs, the skins build outputs, test reports) plus the gitignored local state the
# tools keep here (.claude/ settings and worktree logs, .orchestrator/ run logs and handover).
# Any other ignored path still fails the ignored-files check (e.g. a stray fixture).
build_output='^(!!|\?\?) (target/|(.*/)?node_modules/|(.*/)?dist/|(.*/)?pkg/|packages/client-web/src/wasm(-[a-z]+)?/|packages/skins/[^/]+/build/|(.*/)?test-results/|(.*/)?playwright-report/|\.claude/|\.orchestrator/)'

base="$(git merge-base main HEAD)"
changed="$( { git diff --name-only "$base" HEAD; git diff --name-only HEAD;
  git ls-files --others --exclude-standard; } | sort -u)"
scope="$(bash scripts/check-scope.sh --stdin <<<"$changed")"
case "$mode" in
  auto) case "$scope" in docs|ts) mode=quick ;; rust) mode=rust ;; *) mode=full ;; esac ;;
  quick) if [ "$scope" = rust ] || [ "$scope" = full ]; then
      echo "builder-gate: scope $scope needs $scope steps; --quick ignored"; mode="$scope"; fi ;;
esac
echo "builder-gate: scope $scope, $mode steps, logs in $logs"

failed=()
bg_names=()
bg_pids=()
start_all=$SECONDS

report_step() {
  local name="$1" rc="$2" secs="$3"
  if [ "$rc" -eq 0 ]; then
    echo "PASS $name (${secs}s)"
  else
    echo "FAIL $name (${secs}s, exit $rc; log $logs/$name.log)"
    tail -n 30 "$logs/$name.log" | sed 's/^/    /'
    failed+=("$name")
  fi
}

# step <name> <command...>: runs the command, output to <name>.log, prints one result line.
step() {
  local name="$1"; shift
  local t0=$SECONDS rc=0
  "$@" >"$logs/$name.log" 2>&1 || rc=$?
  report_step "$name" "$rc" "$((SECONDS - t0))"
}

# step_bg <name> <command...>: starts an independent step in the background; collect with wait_steps.
step_bg() {
  local name="$1"; shift
  bg_names+=("$name")
  (
    t0=$SECONDS
    rc=0
    "$@" >"$logs/$name.log" 2>&1 || rc=$?
    printf '%d %d\n' "$rc" "$((SECONDS - t0))" >"$logs/.$name.status"
    exit "$rc"
  ) &
  bg_pids+=("$!")
}

wait_steps() {
  local i name rc secs
  for i in "${!bg_pids[@]}"; do
    name="${bg_names[$i]}"
    rc=0
    wait "${bg_pids[$i]}" || rc=$?
    secs=0
    if [ -f "$logs/.$name.status" ]; then
      read -r rc secs <"$logs/.$name.status"
      rm -f "$logs/.$name.status"
    fi
    report_step "$name" "$rc" "$secs"
  done
  bg_names=()
  bg_pids=()
}
skip() { echo "SKIP $1 ($2)"; }

clean() {
  local dirty
  dirty="$(git status --porcelain | grep -vE "$build_output" || true)"
  [ -z "$dirty" ] && return 0
  echo "uncommitted or untracked files (commit them, or delete them if they are scratch):"
  echo "$dirty"
  return 1
}

ignored_files() {
  local stray
  stray="$(git status --porcelain --ignored | grep '^!! ' | grep -vE "$build_output" || true)"
  [ -z "$stray" ] && return 0
  echo "gitignored files outside build output (they are lost with the worktree):"
  echo "$stray"
  echo "a fixture or test file that must stay: add a '!' exception to .gitignore and commit it"
  return 1
}

ticket_index() {
  if git diff --quiet "$base" -- docs/tickets/README.md; then return 0; fi
  echo "the branch changes docs/tickets/README.md; builders leave it alone (the orchestrator"
  echo "regenerates the index at merge). Undo: git checkout $base -- docs/tickets/README.md"
  git diff --stat "$base" -- docs/tickets/README.md
  return 1
}

# The bindings must already be what scripts/types.sh writes: hash the directory before and after.
gen_hash() {
  find packages/client-sdk/generated -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum
}
bindings() {
  local before after
  before="$(gen_hash)"
  bash scripts/types.sh || return $?
  after="$(gen_hash)"
  [ "$before" = "$after" ] && return 0
  echo "scripts/types.sh changed packages/client-sdk/generated (now regenerated in the worktree):"
  git status --porcelain --untracked-files=all -- packages/client-sdk/generated
  echo "review and commit them; a new Command variant also needs its builder in client-sdk/commands.ts"
  return 1
}

sdk() { pnpm --filter client-sdk typecheck && pnpm --filter client-sdk test; }

# client-web is always type-checked. Without the WASM outputs (builder worktrees usually lack
# them) only the TS2307 "Cannot find module" errors for the wasm-session/wasm-view/wasm-mods/wasm-editor/wasm-ai modules are
# dropped; every other error fails the step.
client_web_typecheck() {
  if [ -f packages/client-web/src/wasm-session/mysteries_wasm.d.ts ] && [ -f packages/client-web/src/wasm-view/mysteries_wasm.d.ts ] && [ -f packages/client-web/src/wasm-mods/mysteries_wasm.d.ts ] && [ -f packages/client-web/src/wasm-editor/mysteries_wasm.d.ts ] && [ -f packages/client-web/src/wasm-ai/mysteries_wasm.d.ts ]; then
    pnpm --filter client-web typecheck
    return $?
  fi
  echo "no WASM outputs: ignoring TS2307 for the wasm-session/wasm-view/wasm-mods/wasm-editor/wasm-ai modules only"
  local out rest
  out="$(cd packages/client-web && pnpm exec tsc --noEmit 2>&1)"
  rest="$(grep -E 'error TS|^ ' <<<"$out" | grep -vE "error TS2307: Cannot find module '[./]*(src/)?wasm-(session|view|mods|editor|ai)/mysteries_wasm\.js'" || true)"
  if grep -q 'error TS' <<<"$rest"; then echo "$rest"; return 1; fi
  if [ -z "$out" ] || grep -q 'error TS' <<<"$out"; then return 0; fi
  echo "$out"; return 1
}

ts_typecheck() {
  local rc=0
  pnpm -r --filter '!client-web' typecheck || rc=1
  client_web_typecheck || rc=1
  return $rc
}

ts_tests() {
  local pkgs pkg
  pkgs="$(grep -oE '^packages/[^/]+' <<<"$changed" | sort -u | cut -d/ -f2)"
  [ -n "$pkgs" ] || { echo "no package touched"; return 0; }
  echo "== i18n lint (ui strings)"
  pnpm --filter i18n test || return $?
  for pkg in $pkgs; do
    [ -f "packages/$pkg/package.json" ] || continue
    case "$pkg" in
      client-web) echo "== client-web (vitest)"; pnpm --filter client-web exec vitest run || return $? ;;
      agent-mcp) echo "== agent-mcp skipped (needs wasm-view + mysteries-server; the orchestrator's check runs it)" ;;
      *) if node -e "process.exit(require('./packages/$pkg/package.json').scripts?.test ? 0 : 1)"; then
           echo "== $pkg"; pnpm --filter "./packages/$pkg" test || return $?
         fi ;;
    esac
  done
}

step clean clean
step conflict-markers bash scripts/check-no-conflict-markers.sh
step ignored-files ignored_files

if [ "$mode" = quick ]; then
  if [ "$scope" = ts ]; then
    step_bg ts-typecheck ts_typecheck
    step_bg ts-tests ts_tests
    wait_steps
  else
    skip typescript "docs scope"
  fi
  skip rust "scope $scope"
elif [ "$mode" = rust ]; then
  step fmt cargo fmt --all --check
  step no-is-human bash scripts/check-no-is-human.sh
  step clippy cargo clippy --workspace --all-targets -- -D warnings
  step rust-tests bash scripts/cargo-test.sh --workspace
  step scenarios-wasm32 cargo check -p mysteries-scenarios --target wasm32-unknown-unknown
  skip mysteries-wasm "rust scope: no mysteries-wasm input changed"
  skip bindings "rust scope: no exported Rust type changed"
  skip sdk "rust scope: no packages/ or exported Rust type changed"
  skip i18n-lint "rust scope: no packages/ file changed"
else
  # Pure Node/TS checks hold no Cargo locks and do not mutate files; start them alongside Cargo
  # and join them before `bindings` (which swaps packages/client-sdk/generated).
  if grep -q '^packages/' <<<"$changed"; then step_bg ts-typecheck ts_typecheck; fi
  step_bg sdk sdk
  step_bg i18n-lint pnpm --filter i18n test
  step fmt cargo fmt --all --check
  step no-is-human bash scripts/check-no-is-human.sh
  step clippy cargo clippy --workspace --all-targets -- -D warnings
  step rust-tests bash scripts/cargo-test.sh --workspace
  # The session tests are a subset of the persist tests (persist implies session) and view has no
  # tests of its own, so those two sets are only linted; every set is linted as pnpm check does.
  for features in session persist mapgen view mods editor; do
    step "mysteries-wasm-$features-clippy" cargo clippy -p mysteries-wasm --features "$features" --all-targets -- -D warnings
  done
  for features in persist mapgen mods editor; do
    step "mysteries-wasm-$features" bash scripts/cargo-test.sh -p mysteries-wasm --features "$features"
  done
  step scenarios-wasm32 cargo check -p mysteries-scenarios --target wasm32-unknown-unknown
  wait_steps
  step bindings bindings
fi
skip browser "e2e and agent-mcp run in the orchestrator's check on main"
skip deny "cargo deny runs in the orchestrator's check"

total=$((SECONDS - start_all))
if [ "${#failed[@]}" -eq 0 ]; then
  echo "builder-gate: PASS ($mode, ${total}s)"
else
  echo "builder-gate: FAIL ($mode, ${total}s): ${failed[*]}"
  exit 1
fi
