# mysteries-derive

Proc-macro crate: `#[derive(Tracked)]` for rows in `mysteries-core` (architecture §2).

- Derive on named-field structs only, with no generics. Rows in `mysteries-core/src/state.rs` are the users.
- Field keys are declaration order (`FieldKey(n)`, `XWriter::FIELD_<NAME>`). Never reorder or insert fields in a derived row without a migration: patches and later saves carry the numbers.
- Setters write only through `Tx::set_field`; the generated code must not touch tables directly, so every write is recorded.
- Generated paths are `::mysteries_core::...`. Do not add a dependency on `mysteries-core` here (it would be a cycle).
- Keep the expansion readable; for a PR, show `cargo expand` output for one struct.
