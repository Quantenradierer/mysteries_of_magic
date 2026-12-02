# T-119: momod CLI: validate, pack, schema, test
Status: ready
Epic: Mod tooling
Depends on: T-047
Architecture: §6 Mod system ("Validator"), §13 Testing (data scenarios), §15 Project structure
Requirements: NFR-02, LP-02
Tests: new CLI tests

## Goal
Mod authors validate, pack and test data mods without a Rust toolchain build of their own.

## Scope
- New crate `crates/momod` (`CLAUDE.md`): `validate <dir|zip>`, `pack`, `schema` (print or write schemas), `test` (run JSON/YAML data scenarios: setup, commands, expected stats).
- Balance lints as warnings.
- CI runs `momod validate` on `data/test-content` and sample mods.

## Out of scope
- `spec-sync` (dropped: it would transcribe reference tabs; see ADR-0004).

## Acceptance criteria
- [ ] Each subcommand has an integration test; errors name mod, file and JSON path.
- [ ] A data scenario in `data/test-content/tests/` runs green through `momod test`.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
