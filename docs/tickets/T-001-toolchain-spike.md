# T-001: Toolchain spike: native + WASM, Worker, MessagePack, golden hashes in 3 browsers
Status: done
Epic: Phase 0: toolchain spike
Depends on: —
Architecture: §16 Roadmap ("Build first" item 1), §4 Determinism, §1 Layering ("The TypeScript ↔ WebAssembly boundary")
Requirements: NFR-03
Tests: `crates/mom-core/tests/golden.rs`, `packages/client-web/e2e/spike.spec.ts`

## Goal
Prove the build chain before anything else: a toy core built natively and with wasm-pack, run in a Web Worker, called over MessagePack, giving the same hashes everywhere.

## Scope
- Toy `mom-core` (spawn, move with east–west wrap, roll, end turn), `mom-std` RNG (xoshiro128**) and xxh3 hashing, `mom-wasm` bindings.
- `packages/client-web` spike page and Playwright test against `fixtures/golden-replay.json`.
- CI: fmt, Clippy with determinism lints, tests, cargo-deny, Playwright in Chromium, Firefox and WebKit.

## Out of scope
- Generated TS types (T-002) and the Rhai hook (T-003).

## Acceptance criteria
- [x] Native `cargo test` and the browser replay produce the hashes in `fixtures/golden-replay.json`.
- [x] Chromium, Firefox and WebKit pass in CI.

## Notes
Finished 2026-12-02. The toy state is replaced by the real entity tables in T-006; its golden log is re-recorded there on purpose.
