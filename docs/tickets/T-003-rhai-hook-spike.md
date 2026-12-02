# T-003: Rhai hook in the spike: integer-only engine, op limit, same hash native and WASM
Status: ready
Epic: Phase 0: toolchain spike
Depends on: T-001
Architecture: §4 Determinism ("Deterministic scripts"), §6 Mod system (ADR-02)
Requirements: NFR-03
Tests: golden replay (native + Playwright), new op-limit test

## Goal
Show that a Rhai script can change simulation state and give bit-identical results natively and in three browsers.

## Scope
- Add `rhai` with `only_i64`, `no_float`, `wasm-bindgen` features; build on `Engine::new_raw()` with `set_max_operations`, call depth and size limits.
- One toy hook (for example `on_end_turn(state) -> i64` that adjusts a counter in the toy state) called from `apply`.
- Extend `fixtures/golden-replay.json` with a step that runs the hook; re-record the hashes on purpose.
- A test where the script loops forever: it stops at the same operation count natively and in WASM, and the command is rejected deterministically.

## Out of scope
- The real `ModApi`, mod loading and script mods (T-120).

## Acceptance criteria
- [ ] Native, Node-WASM (if T-004 landed) and Playwright replays agree on the new hashes.
- [ ] A script containing a float literal fails to compile.
- [ ] The runaway-script test passes on both targets.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Record the compressed WASM size before and after adding Rhai in the PR description; it feeds the size budget in T-004.
