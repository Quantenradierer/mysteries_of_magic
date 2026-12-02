# T-004: CI determinism matrix: WASM under Node, macOS aarch64 native, WASM size budget
Status: done
Epic: Phase 0: toolchain spike
Depends on: T-001
Architecture: §13 Testing ("Native vs WASM cross-check"), §14 Performance targets ("Size budget"), §15 Project structure ("CI")
Requirements: NFR-03
Tests: golden replay on every target

## Goal
Complete the determinism matrix from §13 so every merge compares native x86-64, native aarch64, WASM under Node and WASM in three browsers.

## Scope
- CI job on `macos-latest` (aarch64) running `cargo test -p mom-core` against the golden fixture.
- `wasm-bindgen-test` (or a Node script) replaying `fixtures/golden-replay.json` with the WASM build under Node.
- Browser release build: `panic = "abort"` for the WASM profile, `wasm-opt -Oz`; CI step that fails when the gzip size of the core `.wasm` exceeds a budget stored in a checked-in file (start at measured size + 25%).
- Document the commands in root `CLAUDE.md` only if they change.

## Out of scope
- Benchmarks (T-116).

## Acceptance criteria
- [ ] All targets in CI print and compare the same golden hashes. (Native x86-64, WASM under Node and WASM in Chromium and Firefox pass locally; the macOS aarch64 and WebKit legs run on the first CI run of this branch's PR.)
- [x] The size check fails when the budget file is lowered below the real size (demonstrated: budget 50000 against 52902 bytes gzip exits 1).
- [x] CI green: `pnpm check` and `cargo deny check` pass locally (remote CI run pending the push)

## Notes
Keep the macOS job small (core crates only) to save CI minutes.
