# T-047: Slice system tests and vertical slice gate report
Status: ready
Epic: Vertical slice
Depends on: T-046, T-041, T-027a, T-034, T-038
Architecture: §16 Roadmap ("Vertical slice gate"), §13 Testing
Requirements: SYS-01 (save/load), NFR-02, NFR-03
Tests: AT-SYS-01 (slice form), AT-NFR-02, AT-NFR-03, and all 21 gate tests

## Goal
Close the slice: the three system tests pass and every gate test runs natively and in the browser.

## Scope
- AT-SYS-01 slice form: save a game mid-turn, load it, state hash identical (slots come in T-054).
- AT-NFR-02 mechanic: change `test:unit/spearman` melee in data; the game uses the new value with no code change.
- AT-NFR-03: same seed and save, the same 20 inputs twice ⇒ identical hashes.
- Run all 21 gate scenarios in the WASM build too (Node or browser) and list them in `docs/gates/vertical-slice.md` with results, timings and the measured snapshot size.

## Out of scope
- The owner's play-test (the owner records it in the gate report and flips the gate).

## Acceptance criteria
- [ ] All 21 tests in architecture §16 "Vertical slice gate" pass natively and in WASM (mechanic forms where the AT names original content).
- [ ] `docs/gates/vertical-slice.md` lists each test, the time the slice took, and an estimate for the remaining epics.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The gate is passed only after the owner's online play-test to the end of a battle.
