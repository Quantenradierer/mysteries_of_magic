# T-055: Save migrations and golden save corpus
Status: ready
Epic: Persistence
Depends on: T-054
Architecture: §12 Persistence ("Migrations")
Requirements: NFR-05
Tests: new corpus test

## Goal
Saves stay loadable within a major engine version.

## Scope
- Migration chains per axis (container format, engine state schema, per-mod data version) in `mom-persist`; declarative mod-data migrations (field rename, default).
- `fixtures/saves/` corpus: each release adds saves from the previous one; CI loads all natively and in WASM.
- Replays pin their engine version; document how old WASM builds are kept at versioned URLs.

## Acceptance criteria
- [ ] A test migration (rename a field) upgrades an old save and the game continues.
- [ ] Corpus test runs in CI on both targets.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
