# T-023c: log the end of turn when the pipeline has no phases
Status: ready
Epic: Core foundations
Depends on: T-023
Architecture: §3 (log), §7 (turn pipeline)
Requirements: —
Tests: new regression test in `crates/mom-session/tests` and `crates/mom-persist/tests`

## Goal
A game with an empty turn pipeline can be replayed and saved past its first end of turn (ADR-0510).

## Scope
- Implement the option chosen in ADR-0510 (provisional; the owner may choose the other one): a logged end of turn when no phases run.
- Replay reproduces the turn change from the log; `load` of a save taken after an end of turn succeeds.
- Add the T-026 repro as a regression test: two humans, end of turn, one command, `save` then `load`.
- Re-enable end-of-turn steps in the T-026 generator (`crates/mom-persist/tests/determinism.rs`, `Step`).

## Out of scope
- Mod-defined phases (T-023a, T-023b).

## Acceptance criteria
- [ ] The repro in ADR-0510 loads and continues to the same hash as the game that wrote it.
- [ ] `replay` and `load` reproduce every end of turn with no phases.
- [ ] The T-026 generator includes `EndOfTurn` steps and its four properties pass.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Found by T-026. If the change alters the log's TS types, regenerate them (`pnpm types`).
