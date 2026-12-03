# T-019: mom-modhost: content schemas, typed records, interning
Status: done
Epic: Core foundations
Depends on: T-018a, T-016
Architecture: §5 Rules engine ("Content as data"), §6 Mod system ("Versioned schema", "Validator")
Requirements: NFR-02
Tests: new unit tests (`tests/content.rs`, `tests/schemas.rs`); ADR-0360

## Goal
Content is schema-checked JSON turned into typed records with interned IDs. Reference checks, the cycle check, expressions and the freeze into `Rules` are in T-019a.

## Scope
- Rust content types with `serde` + `schemars` for the kinds the slice needs first: `unit`, `race`, `building`, `terrain`, `ruleConstants`; the rest are added by the tickets that need them.
- Generate JSON Schemas into `data/schemas/1/` (committed; drift test in `cargo test`, like T-002's CI check).
- Validation errors name mod, file and JSON path.
- Intern namespaced IDs to `u16` in sorted-string order.

## Out of scope
- Reference checks, building prerequisite cycle check, expression compile, freeze into `Rules`: T-019a.
- `momod` CLI (T-119), schema migrations (T-121).

## Acceptance criteria
- [ ] A wrong field type, an unknown member and an ID whose kind does not match give one error with the mod, file and JSON path (tests).
- [x] Interned indices identical for permuted file order (test).
- [x] Schemas generated and drift-checked in CI (`tests/schemas.rs`, run by `cargo test --workspace`).
- [x] CI green: `pnpm check` and `cargo deny check` pass
- [x] A missing reference, a cycle and a bad expression each give one error with the JSON path: moved to T-019a.

## Notes
Content IDs follow `namespace:kind/name`. Decisions: ADR-0360 (record layout, kind-first parsing, one interning table, schema files). Duplicate IDs are an error (not in the original scope; added because the interning table needs one owner per ID).
