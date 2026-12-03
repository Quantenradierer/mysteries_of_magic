# T-026: proptest determinism properties
Status: done
Epic: Core foundations
Depends on: T-025
Architecture: §13 Testing ("Determinism properties")
Requirements: NFR-03
Tests: new proptest suite

## Goal
Determinism is tested as a property over random legal command sequences, not assumed.

## Scope
- Generator of random legal command sequences for the current command set (extend as commands are added).
- Properties: replay twice ⇒ same hash; save + load mid-game ⇒ same hash; apply + inverse patch ⇒ original hash; serialise + parse ⇒ identity.
- Short run on every commit; long run in a nightly workflow.
- Narrowed (T-026 build): the generator covers the turn-1 command set, seat-addressed commands, `TurnReady` and `Timeout`. End-of-turn steps are left out because the host cannot replay an end of turn with no pipeline phases (ADR-0510); T-023c adds them back.

## Out of scope
- Cross-platform comparison (T-004 covers it).

## Acceptance criteria
- [x] All four properties pass with the default case count in `cargo test`.
- [x] Nightly workflow file added with a higher case count.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Document in `crates/mom-session/CLAUDE.md` how new commands join the generator.
