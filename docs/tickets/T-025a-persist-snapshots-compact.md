# T-025a: mom-persist: snapshots and compact saves
Status: done
Epic: Core foundations
Depends on: T-025
Architecture: §12 Persistence
Requirements: NFR-03, SYS-01
Tests: new round-trip tests

## Goal
Saves that do not replay from turn 1: a snapshot in the save, and a compact save that keeps only the log since it.

## Scope
- `SaveBody.snapshots: Vec<(u64, Vec<u8>)>`: (seq, canonical state bytes) at a chosen seq.
- Compact save: drop log entries before the oldest snapshot. Load = decode the latest snapshot, check its hash, replay the log tail.
- Hash checkpoints stored separately when a log is trimmed (the trimmed entries' hashes must still be checked).

## Out of scope
- The WASM build and its byte-identity test (T-025b). Storage (T-054), migrations (T-055).

## Acceptance criteria
- [x] A compact save loads to the same hash as the full save of the same game (test).
- [x] A snapshot whose bytes do not match its stored hash is refused on load (test).
- [x] Golden hashes unchanged
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Decided in ADR-0460 (provisional): snapshots only where no seat has ended its turn; snapshot bytes are MessagePack because postcard cannot decode `SeatController`. The every-N-turns policy is T-054's.
