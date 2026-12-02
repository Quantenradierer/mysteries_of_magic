# ADR-0061: Tracked field numbers follow declaration order; writers are built with `XWriter::new`

Status: proposed (provisional, written by T-007)

## Context

Architecture §2 shows `tx.unit(id).set_damage(3)`. A derive macro cannot add an inherent method to `Tx`, which lives in `mom-core`, so the entry point must be a constructor on the generated writer type. Field keys must be stable numbers; the derive can take them from declaration order or from an explicit attribute.

## Decision

1. `#[derive(Tracked)]` generates `XWriter<'w, 'a>` with `XWriter::new(tx, key)`, `set_<field>` methods, and `XWriter::FIELD_<FIELD>` constants. Example: `UnitWriter::new(tx, id).set_x(3)`.
2. Field keys are the field's index in declaration order. Reordering or inserting a field in a derived row is a format change and needs a migration.
3. `tx.unit(id)` sugar is not generated. It can be added later as an extension trait in `mom-core` without changing the derive.

Provisional: the owner may prefer explicit `#[tracked(key = N)]` numbers, which survive reordering at the cost of an attribute per field. Declaration order is the most reversible choice while no patches are saved.

## Consequences

- `mom-derive/CLAUDE.md` warns against reordering derived fields.
- Generated code names `::mom_core` paths, and `mom-core` declares `extern crate self as mom_core`.
- Migrating to explicit numbers later changes only the generated constants and `set_field_bytes` match arms.
