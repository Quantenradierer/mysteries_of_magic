# T-025: mom-persist: save = setup + lock + snapshots + log, MessagePack + deflate
Status: ready
Epic: Core foundations
Depends on: T-022
Architecture: §12 Persistence
Requirements: NFR-03, NFR-05, SYS-01
Tests: new round-trip tests

## Goal
One file format that is a save, a replay and a bug report, written byte-identically natively and in WASM.

## Scope
- New crate `crates/mom-persist` (`CLAUDE.md`).
- `SaveHeader` (magic, format, engine, lock, turn, seats, title) readable without unpacking the body; `SaveBody` (setup, snapshots, log, hash checkpoints, mod data).
- MessagePack (`rmp-serde`) + deflate (`miniz_oxide`); full and compact saves.
- Load = latest snapshot + replay of the log tail, checked against stored hashes.

## Out of scope
- Storage adapters and save slots (T-054), migrations (T-055).

## Acceptance criteria
- [ ] Save, load and continue gives the same hash as never saving (test).
- [ ] The same game saved natively and in WASM produces identical bytes (wasm test).
- [ ] A corrupted hash checkpoint is reported on load.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
`saved_at` comes from the host, not the core.
