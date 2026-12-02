# T-005a: mom-std: ID newtypes, ordered tables, Value
Status: ready
Epic: Core foundations
Depends on: T-005
Architecture: §2 Game state model ("Entities and IDs"), §4 Determinism ("Hash-ordered collections"), §15 (mom-std)
Requirements: —
Tests: new table-driven unit tests; `tests/serial.rs`; `tests/wasm.rs`

## Goal
The ID and table primitives that entity tables and component maps are built from, split off T-005 to keep each PR small.

## Scope
- ID newtypes via a macro (`UnitId`, `CityId`, `WizardId`, `EnchId`, `SiteId`, `ItemId`, `BattleId`, `DecisionId`, `SeatId`), all `u32`, ordered by number.
- `Table<I, T>` over `BTreeMap` with ascending iteration; insert, get, remove.
- `Value` enum (bool, int, `Fx`, text, list, ordered map) with no float variant.
- serde + postcard round trips and pinned bytes for IDs, `Table` and `Value`.
- `tests/wasm.rs`: add the `Value` byte pin to the existing WASM test.
- CI: run `tests/wasm.rs` in the WASM step (install `wasm-bindgen-cli` 0.2.130 with `--locked`, set the runner env var). Pin the CLI to the lockfile's `wasm-bindgen` version.

## Out of scope
- Entity structs and `Tx` (T-006).

## Acceptance criteria
- [ ] Tests: iteration over `Table` is ascending whatever the insert order; IDs order by number.
- [ ] `Value` serialises to identical bytes natively and in the WASM build (pinned bytes in `tests/serial.rs` and `tests/wasm.rs`).
- [ ] CI runs the wasm test on every PR.
- [ ] Update `crates/mom-std/CLAUDE.md`.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The first draft of these modules (ID macro, `Table`, `Value`, their tests and the `Value` golden bytes) was written in the T-005 session and is not on `main`. Rebuild it from this ticket; it is about 150 lines of code and tests.
