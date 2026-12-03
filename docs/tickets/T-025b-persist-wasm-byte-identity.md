# T-025b: mom-persist in the browser build: byte-identical saves in WASM
Status: ready
Epic: Core foundations
Depends on: T-025
Architecture: §12 Persistence, §14 Performance (size budget)
Requirements: NFR-03
Tests: wasm test (Node and browser)

## Goal
The same game saved natively and in WASM produces identical bytes, proven in CI.

## Scope
- Export `save` and `load` through `mom-wasm` (MessagePack in and out, as the other calls) or a wasm-only test build.
- A wasm test: the same setup and log give the same save bytes natively and in WASM (`pnpm --filter client-web test:node` or the browser e2e).
- Report the core `.wasm` gzip size change. The budget is not raised; if the change does not fit, stop and split again.

## Out of scope
- Snapshots and compact saves (T-025a). Save slots (T-054).

## Acceptance criteria
- [ ] Native and WASM save bytes are identical for one recorded game (test).
- [ ] Core WASM gzip size is within the existing budget (report the delta).
- [ ] Golden hashes unchanged
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
`mom-persist` is `std` (ADR-0430). If rmp-serde or miniz_oxide does not build for `wasm32-unknown-unknown` in the browser build, write a provisional ADR in 0430-0439 and split again.
