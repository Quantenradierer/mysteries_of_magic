# T-019a: mom-modhost: reference checks, building cycles, expressions, freeze into Rules
Status: ready
Epic: Core foundations
Depends on: T-019, T-014b, T-016
Architecture: §5 Rules engine ("Content as data"), §6 Mod system ("Validator", "Loading is one pipeline")
Requirements: NFR-02
Tests: new unit tests

## Goal
The typed, interned records from T-019 are checked against each other and frozen into an immutable `Rules` value.

## Scope
- Reference checks: every ID a record names (`unit.race`, `building.requires`) exists, with a JSON path to the field.
- Building prerequisite cycle check, reported with the IDs on the cycle.
- Expressions in content compile against the schema of their record kind (`Expr::compile`, ADR-0201); a bad expression reports its span and JSON path. This ticket adds one optional expression field to `building` (neutral name, test content only).
- Freeze the checked content into `Rules` (mom-rules), shared by core, AI and explain.

## Out of scope
- Patches (T-020), test-content mod (T-021), other content kinds.

## Acceptance criteria
- [ ] A missing reference, a cycle and a bad expression each give one error with the JSON path (tests).
- [ ] The same content in any mod order freezes to equal `Rules` (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from T-019 (ADR-0360 explains the record layout and interning this builds on). Checks run only on `Content` as built by `build_content`; no check reads files.
