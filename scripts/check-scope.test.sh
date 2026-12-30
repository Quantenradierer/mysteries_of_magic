#!/usr/bin/env bash
# Cases for scripts/check-scope.sh (T-169). Run: bash scripts/check-scope.test.sh
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/check-scope.sh"
failures=0

expect() {
  local want="$1"; shift
  local got
  got=$(printf '%b' "$1" | bash "$script" --stdin)
  if [ "$got" != "$want" ]; then
    echo "FAIL: expected $want, got $got for: $1" >&2
    failures=$((failures + 1))
  fi
}

# Whether the branch needs the real-browser tests (--browser, design).
expect_browser() {
  local want="$1"; shift
  local got
  got=$(printf '%b' "$1" | bash "$script" --browser --stdin)
  if [ "$got" != "$want" ]; then
    echo "FAIL: expected browser $want, got $got for: $1" >&2
    failures=$((failures + 1))
  fi
}

expect docs ''
expect docs 'docs/tickets/T-169-check-scope-script.md\n'
expect docs 'design docs'
expect docs 'packages/client-web/README.md\n'
expect ts 'packages/client-web/src/main.ts\n'
expect ts 'packages/ui/src/app.tsx\ndocs/tickets/T-169.md\n'
expect full 'packages/ui/src/app.tsx\ncrates/mysteries-core/src/lib.rs\n'
expect full 'crates/mysteries-core/src/lib.rs\n'
expect full 'crates/mysteries-core/README.md\n'
expect rust 'crates/mysteries-scenarios/tests/core_race_units.rs\ndata/core-content/content/units.json\n'
expect rust 'crates/mysteries-scenarios/src/lib.rs\ndocs/tickets/T-180h.md\n'
expect rust 'crates/mysteries-mod/src/main.rs\n'
expect rust 'crates/mysteries-rules-core/tests/battle_end.rs\n'
expect full 'crates/mysteries-rules-core/src/lib.rs\ncrates/mysteries-rules-core/tests/battle_end.rs\n'
expect full 'crates/mysteries-wasm/tests/main.rs\n'
expect full 'crates/mysteries-scenarios/Cargo.toml\n'
expect full 'data/test-content/content/units.json\n'
expect full 'data/core-content/content/units.json\npackages/i18n/src/en.json\n'
expect full 'packages/ui/src/app.tsx\ncrates/mysteries-scenarios/src/lib.rs\n'
expect full 'Cargo.lock\n'
expect full 'packages/client-web/Cargo.toml\n'
expect full 'rust-toolchain.toml\n'
expect full 'deny.toml\n'
expect full 'data/test-content/unit.json\n'
expect full 'fixtures/golden-replay.json\n'
expect full 'package.json\n'
expect full 'scripts/check-scope.sh\n'
expect full 'docs/README.md\npackage.json\n'

expect_browser no ''
expect_browser no 'docs/tickets/T-169.md\n'
expect_browser no 'packages/client-web/CLAUDE.md\n'
expect_browser yes 'packages/client-web/src/main.ts\n'
expect_browser yes 'packages/client-web/test/demo.test.ts\n'
expect_browser yes 'packages/ui/src/app.tsx\n'
expect_browser yes 'packages/client-sdk/core-client.ts\n'
expect_browser yes 'packages/renderer/src/map-renderer.ts\n'
expect_browser yes 'packages/i18n/en.json\n'
expect_browser yes 'packages/skins/placeholder/manifest.json\n'
expect_browser yes 'packages/agent-mcp/src/server.ts\n'
expect_browser no 'packages/agent-mcp/CLAUDE.md\n'
expect_browser yes 'crates/mysteries-wasm/src/lib.rs\n'
expect_browser yes 'crates/mysteries-core/src/lib.rs\n'
expect_browser yes 'crates/mysteries-session/src/lib.rs\n'
expect_browser yes 'crates/mysteries-server/src/main.rs\n'
expect_browser yes 'crates/mysteries-persist/src/lib.rs\n'
expect_browser yes 'crates/mysteries-std/src/rng.rs\n'
expect_browser no 'crates/mysteries-rules-core/src/lib.rs\n'
expect_browser no 'crates/mysteries-combat/src/lib.rs\ndata/test-content/content/units.json\n'
expect_browser no 'data/core-content/content/units.json\ncrates/mysteries-scenarios/src/lib.rs\n'
expect_browser no 'crates/mysteries-rules/src/lib.rs\nscripts/check-scope.sh\n'
expect_browser yes 'crates/mysteries-rules/src/lib.rs\nfixtures/golden-replay.json\n'
expect_browser yes 'Cargo.lock\n'
expect_browser yes 'rust-toolchain.toml\n'
expect_browser yes 'package.json\n'
expect_browser yes 'pnpm-lock.yaml\n'
expect_browser yes 'scripts/wasm-build.sh\n'
expect_browser yes 'docs/README.md\ncrates/mysteries-wasm/Cargo.toml\n'

# Whether the branch needs the WASM size check (--wasm, design).
expect_wasm() {
  local want="$1"; shift
  local got
  got=$(printf '%b' "$1" | bash "$script" --wasm --stdin)
  if [ "$got" != "$want" ]; then
    echo "FAIL: expected wasm $want, got $got for: $1" >&2
    failures=$((failures + 1))
  fi
}

expect_wasm no ''
expect_wasm no 'docs/tickets/T-187.md\n'
expect_wasm no 'packages/client-web/src/main.ts\npackages/ui/src/app.tsx\n'
expect_wasm no 'crates/mysteries-core/CLAUDE.md\n'
expect_wasm no 'crates/mysteries-rules-core/src/lib.rs\n'
expect_wasm no 'data/core-content/content/units.json\ncrates/mysteries-scenarios/src/lib.rs\n'
expect_wasm no 'crates/mysteries-rules/Cargo.toml\n'
expect_wasm yes 'crates/mysteries-wasm/src/lib.rs\n'
expect_wasm yes 'crates/mysteries-core/src/lib.rs\n'
expect_wasm yes 'scripts/wasm-build.sh\n'
expect_wasm yes 'packages/client-web/scripts/wasm-size.mjs\n'
expect_wasm yes 'packages/client-web/wasm-size-budget.json\n'
expect_wasm yes 'Cargo.toml\n'
expect_wasm yes 'Cargo.lock\n'
expect_wasm yes 'rust-toolchain.toml\n'
expect_wasm yes '.cargo/config.toml\n'
expect_wasm yes 'docs/README.md\ncrates/mysteries-wasm/Cargo.toml\n'

if [ "$failures" -ne 0 ]; then
  echo "check-scope.test: $failures case(s) failed" >&2
  exit 1
fi
echo "check-scope.test: ok"
