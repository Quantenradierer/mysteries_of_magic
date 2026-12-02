# T-005: mom-std: Fx fixed-point, mul_div with named rounding, rationals, wrap helpers
Status: done
Epic: Core foundations
Depends on: T-001
Architecture: §4 Determinism ("Classic integer behaviour"), §15 (mom-std)
Requirements: —
Tests: table-driven unit tests; `tests/serial.rs` (native); `tests/wasm.rs` (wasm32, under Node)

## Goal
The integer maths every rule crate uses, with no floats and no hidden rounding.

## Scope
- `Fx(i64)` in milli-units with add/sub (exact) and `mul_round`/`div_round` (named rounding).
- `mul_div(a, b, c, Rounding)` where `Rounding` is `Floor`, `Trunc`, `HalfUp`, `Ceil`; rationals parsed from strings like `"3/2"` (`Ratio`), decimals refused.
- `wrap_i16`, `wrap_u8`, `trunc_div` helpers (named, documented; used only behind option flags).
- serde + postcard round trip and pinned bytes for `Fx`.

## Out of scope
- ID newtypes, `Table<I, T>` and `Value`: split off to T-005a (see Notes).
- Entity structs and `Tx` (T-006).

## Acceptance criteria
- [x] Table-driven tests for every rounding mode, including negative numbers and overflow (overflow panics, as `overflow-checks` is on).
- [x] `Fx` serialises to identical bytes natively and in the WASM build (`cargo build --target wasm32-unknown-unknown` + one wasm test). `Value` is in T-005a.
- [x] Update `crates/mom-std/CLAUDE.md`.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Every call site must name its rounding; there is deliberately no `Default` for `Rounding`. The `HalfUp` tie rule and the varint encoding are provisional (ADR-0010).

Split: the ticket as first written was about 670 lines, over the README's budget. The ID macro, `Table<I, T>` and `Value` moved to T-005a with their tests, and this PR keeps the fixed-point part (about 390 lines).

The WASM test needs `wasm-bindgen-cli` 0.2.130 installed locally (see `crates/mom-std/CLAUDE.md`). CI's WASM step only builds `mom-std` for wasm32 and does not run the test yet; T-005a adds that.
