# T-008a: mom-core: seats vs wizards, rule_profile, setup window
Status: ready
Epic: Core foundations
Depends on: T-008
Architecture: §2 Game state model ("Seats are not wizards"), §3 Settings that change rules
Requirements: NFR-03
Tests: new unit tests, golden replay

## Goal
A seat is a controller slot; a wizard is the in-game entity; a wizard's `rule_profile` is fixed at setup, so AI takeover never changes which rules apply.

## Scope
- `SeatController` (local human, remote human, AI profile, empty) and a `seats` table keyed by `SeatId`, with its `Row` and `TableKey` entry.
- `Wizard.rule_profile` (`Human`, `Ai`) and the wizard's seat link, set when the wizard is created.
- Setup commands (`SetSeat`, `CreateWizard`) accepted only in turn 1 (the setup window); after that `rule_profile` cannot change because no command writes it.
- CI grep check (script in `scripts/`) that fails on `is_human`-style checks in simulation crates.
- Golden hashes re-recorded on purpose: the new `seats` table changes the canonical state bytes.

## Out of scope
- Decisions, Debug and SetOption commands (T-009); the session host's controllers and seat-to-wizard authentication (T-022).

## Acceptance criteria
- [ ] Setup commands are rejected after turn 1 and change nothing; no command changes a wizard's `rule_profile`.
- [ ] A rejected command still leaves the state hash unchanged over the new command kinds (extend the T-008 property test).
- [ ] The grep check fails on a planted `is_human` check and passes on the tree.
- [ ] Generated TS types updated and drift check green.
- [ ] Golden hashes re-recorded on purpose in this PR, with the reason in the commit message.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
- `rule_profile` names are engine terms: the ticket uses `Human` and `Ai`, while architecture §2 writes `ClassicHuman` and `ClassicAi`. Use the ticket's names and record the choice in the ADR for the setup window.
- The setup-window rule is open in the docs: write it as a proposed ADR in `docs/adr/` (0071 or the next free number in 0070-0079).
