# T-029: mom-rules-classic skeleton and slice map generator
Status: done
Epic: Vertical slice
Depends on: T-021, T-023, T-012
Architecture: §5 Rules engine (rule functions), §9 Map ("Map generators"), §15 Project structure
Requirements: WLD-02, NFR-02
Tests: new generator tests

## Goal
A home for the base ruleset's Rust rule functions and a small generated one-plane map for the slice.

## Scope
- New crate `crates/mom-rules-classic` (`CLAUDE.md`): the `MapGenerator` trait and the slice generator. Delivered.
- `MapGenerator` trait (`id`, `params_schema`, `generate(params, rules, tx, progress)`). The `rng` argument is replaced by drawing on the `mapgen` stream through `Tx` (ADR-0550). Delivered.
- Slice generator: one plane, configurable small size (default 30 × 20), east–west wrap, land blobs and the three test land terrains plus ocean, on the `mapgen` stream only. Delivered.
- `mom_core::tx::transact`: runs a non-command rule function in one transaction, rolled back on refusal (ADR-0550). Delivered.
- Moved out of this ticket: registering stats, rule functions and phase bodies by name (T-029b), and the WASM half of the map check (T-029a, ADR-0552).

## Out of scope
- The full generator (T-058 – T-060).

## Acceptance criteria
- [x] Same seed ⇒ same map hash; different seed ⇒ different map (native). The WASM half moved to T-029a.
- [x] Land share within a configured band (test over 20 seeds).
- [x] Golden hashes unchanged (no golden re-recorded; `transact` adds no state).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The crate name follows architecture §15; ADR-0004 may rename it to the base ruleset. Do not add rule data in Rust: numbers live in content. Split on the ~400-line rule: the WASM check and rule registration are T-029a and T-029b. Provisional ADRs: 0550 (generators and `transact`), 0551 (slice defaults and terrain codes), 0552 (WASM check in its own build).
