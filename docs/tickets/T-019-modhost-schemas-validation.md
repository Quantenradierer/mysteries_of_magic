# T-019: mom-modhost: content schemas, validation, interning, reference checks
Status: ready
Epic: Core foundations
Depends on: T-018a, T-016
Architecture: §5 Rules engine ("Content as data"), §6 Mod system ("Versioned schema", "Validator")
Requirements: NFR-02
Tests: new unit tests

## Goal
Content is schema-checked JSON turned into an immutable `Rules` value with interned IDs.

## Scope
- Rust content types with `serde` + `schemars` for the kinds the slice needs first: `unit`, `race`, `building`, `terrain`, `ruleConstants`; the rest are added by the tickets that need them.
- Generate JSON Schemas into `data/schemas/1/` (committed; CI drift check like T-002).
- Validation errors name mod, file and JSON path.
- Intern namespaced IDs to `u16` in sorted-string order; reference checks; building prerequisite cycle check; compile expressions; freeze into `Rules`.

## Out of scope
- `momod` CLI (T-119), schema migrations (T-121).

## Acceptance criteria
- [ ] A missing reference, a cycle and a bad expression each give one error with the JSON path (tests).
- [ ] Interned indices identical for permuted file order (test).
- [ ] Schemas generated and drift-checked in CI.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Content IDs follow `namespace:kind/name`.
