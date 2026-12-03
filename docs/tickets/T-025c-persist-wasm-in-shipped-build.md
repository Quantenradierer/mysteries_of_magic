# T-025c: mom-persist in the shipped browser build within the size budget
Status: blocked (owner decision: ADR-0480 option for shipping the save codec)
Epic: Core foundations
Depends on: T-025b
Architecture: §12 Persistence, §14 Performance (size budget)
Requirements: NFR-03
Tests: wasm test (Node) and browser e2e

## Goal
Players can save and load in the browser build, with the save codec inside the size budget.

## Scope
- Ship the `SessionHandle` save/load (T-025b, `persist` feature of `mom-wasm`) the way the owner picks in ADR-0480: a separate persistence WASM module, or a raised core budget.
- The shipped build's save bytes stay identical to native (the T-025b tests run against it).
- Report the size of what ships.

## Out of scope
- Save slots and storage in OPFS/IndexedDB (T-054). Migrations (T-055).

## Acceptance criteria
- [ ] The shipped browser build saves and loads a game with bytes identical to native (test).
- [ ] The shipped WASM is within its budget, with the budget change (if any) recorded in ADR-0480's follow-up.
- [ ] Golden hashes unchanged
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from T-025b because the codec adds about 175 KB gzip to the core, over its 365,000-byte budget (ADR-0480, T-025b report).
