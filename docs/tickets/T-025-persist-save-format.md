# T-025: mom-persist: save = setup + lock + log, MessagePack + deflate
Status: done
Epic: Core foundations
Depends on: T-022
Architecture: §12 Persistence
Requirements: NFR-03, NFR-05, SYS-01
Tests: new round-trip tests

## Goal
One file format that is a save, a replay and a bug report, written by `mom-persist`.

## Scope
- New crate `crates/mom-persist` (`CLAUDE.md`), `std` (ADR-0430).
- `SaveHeader` (magic, format, engine, lock, turn, seats, title, saved_at) readable without unpacking the body; `SaveBody` (setup, initial hash, log).
- MessagePack (`rmp-serde`) + deflate (`miniz_oxide`), full saves.
- Load = initial state from the setup + replay of the whole log, checked against the stored hashes.

## Out of scope
- Snapshots and compact saves: T-025a. The WASM build and its byte-identity test: T-025b.
- Mod data and thumbnails in the body (added with T-121 and T-054).
- Storage adapters and save slots (T-054), migrations (T-055).

## Acceptance criteria
- [x] Save, load and continue gives the same hash as never saving (test).
- [ ] The same game saved natively and in WASM produces identical bytes (wasm test): moved to T-025b.
- [x] A corrupted hash checkpoint is reported on load.
- [x] Golden hashes unchanged (no core rule code changed).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
`saved_at` comes from the host, not the core.
Snapshots and compact saves were split to T-025a; the WASM build to T-025b (ADR-0430).
Hash checkpoints are the hash in each log entry; no separate list yet.
