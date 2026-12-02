# T-121: Content schema versions and migrations
Status: ready
Epic: Mod tooling
Depends on: T-119
Architecture: §6 Mod system ("Versioned schema", "Versions and save compatibility")
Requirements: NFR-05
Tests: new migration tests

## Goal
Old data mods keep loading when content schemas change.

## Scope
- Schema folders per `schemaVersion`; migration functions between versions applied at load; CI loads content written for every older version.
- Mod save data versions with migrations; `removable` mods with removal migrations.

## Acceptance criteria
- [ ] A test mod written for schema 1 loads under schema 2 with a renamed field.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
