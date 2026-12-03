# T-029a: Slice map hash in WASM, in its own build
Status: ready
Epic: Vertical slice
Depends on: T-029
Architecture: §9 ("Map generators"), §14 (size budget), §13 (WASM determinism)
Requirements: WLD-02, NFR-02
Tests: WASM replay under Node for the slice map hash

## Goal
Show that the slice generator gives the same map hash in WASM as natively, without touching the shipped core's size budget.

## Scope
- `mom-wasm` feature `mapgen` (off by default): exports `slice_map_hash(seed: &str, width: u16, height: u16)` (seed as a decimal string, ADR-0006) and loads the terrain IDs from `data/test-content` through `mom-modhost`.
- Built on its own with `pnpm wasm:mapgen` into `packages/client-web/src/wasm-mapgen`, following the `persist` pattern (ADR-0480, ADR-0552). Never part of `pnpm wasm`.
- `fixtures/slice-map.json`: seeds and their native map hashes, written by a native test; `packages/client-web/scripts/mapgen-node.mjs` checks the WASM build against it. Added to `test:node`.
- Native test in `crates/mom-wasm` (feature `mapgen`) checks the same fixture.

## Out of scope
- Any change to the shipped core or `wasm-size-budget.json`.
- Generators other than the slice generator.

## Acceptance criteria
- [ ] Native and WASM map hashes match `fixtures/slice-map.json` for at least 5 seeds.
- [ ] Different seeds give different hashes in WASM.
- [ ] The shipped `pnpm wasm` build and `size:wasm` are unchanged (budget 365,000 not raised).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
If the owner accepts ADR-0552 differently, follow that decision. The fixture is a golden in the sense of CLAUDE.md: re-record only on purpose, with the reason in the commit.
