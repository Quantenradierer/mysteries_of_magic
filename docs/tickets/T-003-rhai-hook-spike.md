# T-003: Rhai hook in the spike: integer-only engine, op limit, same hash native and WASM
Status: done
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
- [x] Native, Node-WASM (if T-004 landed) and Playwright replays agree on the new hashes. Native, Node-WASM (`pnpm --filter client-web test:node`, T-004 has landed) and Playwright (Chromium, Firefox, WebKit in the Playwright container) agree.
- [x] A script containing a float literal fails to compile.
- [x] The runaway-script test passes on both targets.
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Record the compressed WASM size before and after adding Rhai in the PR description; it feeds the size budget in T-004.

Built as ticket-size work (no split needed). Deviations from the Scope, recorded in `docs/adr/0007-rhai-spike-features-and-limits.md` (proposed, provisional, for the owner):
- `wasm-bindgen` is not enabled: rhai rejects it together with `no_std` and on non-WASM targets. `no_std` is added so `mom-core` stays no_std (CLAUDE.md, hard rules).
- The hook source is part of `GameState` (hashed and saved); the runaway case uses `GameHandle.withHook` in mom-wasm and a second scenario in the golden fixture.
- The size budget in `packages/client-web/wasm-size-budget.json` is raised from 66,128 to 352,555 bytes gzip (measured 282,044 plus 25%). Owner to confirm.

WASM size, `mom_wasm_bg.wasm` from `pnpm wasm` (`wasm` profile, as T-004's gate measures it):
- before Rhai: 52,902 bytes gzip -9 (T-004's measurement)
- after Rhai: 788,682 bytes raw, 282,044 bytes gzip -9
- Rhai adds about 230 KB gzip. T-004's budget was raised to cover it (see ADR-0007); the owner decides whether the engine's footprint must shrink instead.

Golden hashes: re-recorded on purpose. `GameState` gained `counter` and `hook` fields, which change the canonical bytes of every state, so all five replay hashes changed. The rule change is the EndTurn step now running the Rhai hook. The runaway scenario's hash was recorded as the state hash after the rejected command, which equals the starting state hash (checked by the test). The rebase onto main did not change any hash.
