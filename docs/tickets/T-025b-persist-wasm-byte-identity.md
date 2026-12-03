# T-025b: mom-persist in the browser build: byte-identical saves in WASM
Status: done
Epic: Core foundations
Depends on: T-025
Architecture: §12 Persistence, §14 Performance (size budget)
Requirements: NFR-03
Tests: wasm test (Node and browser)

## Goal
The same game saved natively and in WASM produces identical bytes, proven in CI.

## Scope
- `mom-wasm` exports `SessionHandle` (new, submit, hash, save, load) behind the `persist` feature. MessagePack in and out, as the other calls; the save crosses as the `.momr` bytes.
- The feature is built on its own into `packages/client-web/src/wasm-persist` (`pnpm wasm:persist`), the "wasm-only test build" the ticket allows. The shipped core does not include it.
- A wasm test: the recorded game in `fixtures/save-replay.json` gives the same save bytes in WASM (`test:node`, `save-node.mjs`), and the native save loads in WASM. The native side is `cargo test -p mom-wasm --features persist`.
- Report the core `.wasm` gzip size change (the core is unchanged: 364,475 on main, 364,466 on this branch). The persist build measures 539,891 bytes gzip, over the budget; see ADR-0480 and T-025c.

## Out of scope
- Snapshots and compact saves (T-025a). Save slots (T-054).
- Shipping save/load in the browser core within budget: T-025c (ADR-0480).

## Acceptance criteria
- [x] Native and WASM save bytes are identical for one recorded game (test).
- [x] Core WASM gzip size is within the existing budget (report the delta). Delta: -9 bytes against main (364,475 to 364,466, budget 365,000). The persist build is 539,891 bytes, which does not fit: split to T-025c.
- [x] Golden hashes unchanged
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
`mom-persist` is `std` (ADR-0430). rmp-serde and miniz_oxide build for `wasm32-unknown-unknown`. The size did not fit the budget, so the save codec is not in the shipped core: provisional ADR-0480 asks the owner to choose how it ships. Split: T-025c (blocked on that choice).
