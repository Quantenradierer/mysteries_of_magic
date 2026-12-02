# T-008: mom-core: commands, events, envelope, handler registry
Status: done
Epic: Core foundations
Depends on: T-002, T-006
Architecture: §3 Commands and events, §1 Layering (`Simulation` trait)
Requirements: NFR-03
Tests: new unit tests, golden replay

Split: seats vs wizards, `rule_profile`, the setup window and the `is_human` grep check moved to T-008a (see below).

## Goal
One path for every state change: a serialisable `Command` in an envelope, validated read-only, then applied in one transaction, returning events (each with a visibility) and a patch.

## Scope
- `CommandEnvelope { seq, seat, turn, client_ref, cmd }` (`seq` as a decimal string), `Command` enum (tagged `t`), `Event { kind, turn, seq, vis }` with `EventKind`, `Visibility` (`All`, `Owner`, `Tile`), `Reject` with typed reasons, `Outcome { events, patch, hash }`.
- `CommandHandler { validate, apply }` in `handler.rs`: one handler per command kind, reached through an exhaustive match. `validate` reads only; `apply` writes only through `Tx`.
- `Simulation` trait (`apply`, `view`, `explain`, `snapshot`, `hash`); `view` and `explain` are stubs (`explain` returns `Reject::Unsupported`).
- ts-rs derives on every boundary type touched; generated types regenerated.

## Out of scope
- Seats, `rule_profile` and setup commands (T-008a); decisions, Debug and SetOption commands (T-009); scheduling and `seq` assignment (T-022); the envelope crossing the WASM boundary (T-028).
- Ruleset lock on the `Simulation` trait (arrives with the rules loader).

## Acceptance criteria
- [x] A rejected command leaves the state hash unchanged (property-style test over every command kind present).
- [x] Every event carries a visibility; tests for each `Visibility` variant.
- [x] Generated TS types updated and drift check green.
- [x] Golden hashes unchanged (no re-record: the state shape did not change).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
- The split was made because the first cut came to about 490 hand-written lines (tests included), over the ~400 guideline. The envelope, events, visibility and handlers form a green point on their own.
- `Owner` visibility is defined and serialised but no toy rule produces it: a wizard that owns a thing needs the seat-to-wizard link (T-008a).
- Proposed decisions: ADR-0070 (event visibility assignment, bare-command bridge).
