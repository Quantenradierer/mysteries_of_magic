# T-008: mom-core: commands, events, envelope, handler registry, seats vs wizards, rule_profile
Status: ready
Epic: Core foundations
Depends on: T-002, T-006
Architecture: §3 Commands and events, §2 Game state model ("Seats are not wizards"), §1 Layering (`Simulation` trait)
Requirements: NFR-03
Tests: new unit tests, golden replay

## Goal
One path for every state change: a serialisable `Command` in an envelope, validated then applied in one transaction, returning events and a patch.

## Scope
- `CommandEnvelope { seq, seat, turn, client_ref, cmd }`, `Command` enum (tagged `t`), `Event { kind, turn, seq, vis }`, `Visibility`, `Reject` with typed reasons, `Outcome { events, patch, hash }`.
- `CommandHandler { validate, apply }` registry keyed by command kind; `Simulation` trait (`apply`, `snapshot`, `hash`; `view`/`explain` stubs).
- Seats (`SeatId` → controller kind: local human, remote human, AI profile, empty) separate from wizards; `Wizard.rule_profile` (`Human`, `Ai`) fixed at setup.
- CI grep check (script in `scripts/`) that fails on `is_human`-style checks in simulation crates.
- ts-rs derives on all boundary types; regenerate.

## Out of scope
- Decisions, Debug and SetOption commands (T-009); scheduling and `seq` assignment (T-022).

## Acceptance criteria
- [ ] A rejected command leaves the state hash unchanged (property-style test over every command kind present).
- [ ] Every event carries a visibility; tests for each `Visibility` variant.
- [ ] Generated TS types updated and drift check green.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
`rule_profile` names are engine terms; the base ruleset data decides what they change.
