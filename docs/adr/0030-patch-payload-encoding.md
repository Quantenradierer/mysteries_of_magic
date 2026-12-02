# ADR-0030: Patch ops carry postcard bytes, whole rows

Status: proposed (provisional, written by T-006)

## Context

Architecture §2 sketches `PatchOp` with typed payloads: `Create { table, id, value: Value }`, `Set { table, id, field, value, prev }`. `Value` (ADR-0020) is for component maps and content data. Entity rows are typed Rust structs (`Unit`, `City`, ...) and have no `Value` form yet. Field keys are produced by `#[derive(Tracked)]`, which is T-007.

## Decision

1. `Create`, `Delete` and `Set` hold the table key and row as postcard bytes (`Vec<u8>`), the same canonical encoding the state hash uses. `Tile` keeps its typed fields.
2. `Set` records the whole row before and after the write, not one field. Field-level ops arrive with `#[derive(Tracked)]` (T-007), which replaces the `Set` payload with field keys; `Tile` and the table/ID layout stay.
3. Patch bytes are produced and consumed only by `mom-core`, so a decode failure is a bug and panics.
4. `TableKey` values are never renumbered. Patches are not saved yet; once they are logged, the numbers join the save format.

Provisional: the owner may prefer typed `Value` payloads. Bytes are the most reversible choice: they need no entity-to-`Value` mapping, and T-007 can switch `Set` to field keys without changing `Create` or `Delete`.

## Consequences

- Undo, network deltas and replay viewers work on whole rows until T-007; deltas are larger than they need to be.
- Keys are encoded the same way as rows, so a `StreamKey` (named RNG stream) and a `UnitId` use one code path.
- Architecture §2 should be updated when the owner accepts this ADR.
