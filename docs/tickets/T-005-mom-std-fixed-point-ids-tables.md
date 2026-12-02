# T-005: mom-std: Fx fixed-point, mul_div with named rounding, IDs, ordered tables, Value
Status: ready
Epic: Core foundations
Depends on: T-001
Architecture: §4 Determinism ("Classic integer behaviour"), §2 Game state model ("Entities and IDs")
Requirements: —
Tests: new table-driven unit tests

## Goal
The integer maths and data primitives every rule crate uses, with no floats and no hidden ordering.

## Scope
- `Fx(i64)` in milli-units with add/sub/mul/div; `mul_div(a, b, c, Rounding)` where `Rounding` is `Floor`, `Trunc`, `HalfUp`, `Ceil`; rationals parsed from strings like `"3/2"`.
- `wrap_i16`, `wrap_u8`, `trunc_div` helpers (named, documented; used only behind option flags).
- ID newtypes via a macro (`UnitId`, `CityId`, `WizardId`, `EnchId`, `SiteId`, `ItemId`, `BattleId`, `DecisionId`, `SeatId`), all `u32`.
- `Table<I, T>` over `BTreeMap` with ascending iteration; `Value` enum with no float variant.
- serde + postcard round trips for all of the above.

## Out of scope
- Entity structs and `Tx` (T-006).

## Acceptance criteria
- [ ] Table-driven tests for every rounding mode, including negative numbers and overflow (overflow panics, as `overflow-checks` is on).
- [ ] `Value` and `Fx` serialise to identical bytes natively and in the WASM build (`cargo build --target wasm32-unknown-unknown` + one wasm test).
- [ ] Update `crates/mom-std/CLAUDE.md`.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Every call site must name its rounding; there is deliberately no `Default` for `Rounding`.
