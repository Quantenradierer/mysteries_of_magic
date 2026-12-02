# T-026: proptest determinism properties
Status: ready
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

## Out of scope
- Cross-platform comparison (T-004 covers it).

## Acceptance criteria
- [ ] All four properties pass with the default case count in `cargo test`.
- [ ] Nightly workflow file added with a higher case count.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Document in `crates/mom-session/CLAUDE.md` how new commands join the generator.
