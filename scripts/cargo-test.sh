#!/usr/bin/env bash
# Runs Rust tests: with cargo-nextest when it is installed (all test binaries in
# parallel; settings in .config/nextest.toml), else with cargo test. The arguments select what is
# tested, e.g. `--workspace` or `-p mysteries-wasm --features view`.
# nextest runs no doctests, so `cargo test --doc` follows it while any crate has a code block in its
# doc comments (none today). Set MYSTERIES_NO_NEXTEST=1 to force cargo test.
set -euo pipefail

cd "$(dirname "$0")/.."

# True if any crate's src/ has a fenced Rust doctest (ignoring non-Rust fences like ```json).
has_rust_doctests() {
  local files
  files="$(grep -rlFZ '```' crates/*/src 2>/dev/null | tr '\0' '\n' || true)"
  [ -n "$files" ] || return 1
  grep -rlFZ '```' crates/*/src 2>/dev/null | xargs -0 awk '
    FNR == 1 { in_fence = 0 }
    /^[[:space:]]*\/\/[\/!][[:space:]]*```/ {
      line = $0
      sub(/^[[:space:]]*\/\/[\/!][[:space:]]*```/, "", line)
      gsub(/^[[:space:]]+|[[:space:]]+$/, "", line)
      if (!in_fence) {
        in_fence = 1
        if (line == "") { found = 1; exit 0 }
        n = split(line, toks, /[[:space:],]+/)
        rust_ok = 1
        for (i = 1; i <= n; i++) {
          if (toks[i] == "") continue
          if (toks[i] !~ /^(rust|no_run|should_panic|compile_fail|ignore|standalone_crate|edition[0-9]{4})$/) {
            rust_ok = 0; break
          }
        }
        if (rust_ok) { found = 1; exit 0 }
      } else if (line == "") {
        in_fence = 0
      }
    }
    END { exit(found ? 0 : 1) }
  '
}

if [ -z "${MYSTERIES_NO_NEXTEST:-}" ] && cargo nextest --version >/dev/null 2>&1; then
  # --no-tests=pass: like cargo test, a selection with no tests (mysteries-wasm --features view) passes.
  cargo nextest run --no-tests=pass "$@"
  if has_rust_doctests; then
    cargo test --doc "$@"
  fi
else
  [ -n "${MYSTERIES_NO_NEXTEST:-}" ] || echo "cargo-test: cargo-nextest is not installed; running cargo test" >&2
  cargo test "$@"
fi
