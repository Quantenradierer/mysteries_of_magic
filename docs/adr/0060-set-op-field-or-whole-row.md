# ADR-0060: Set ops name a field, or the whole row

Status: proposed (provisional, written by T-007)

## Context

ADR-0030 said that T-007 would replace the whole-row `Set` payload with field keys. Architecture §2 shows `Set { table, id, field, value, prev }`. Two kinds of write still exist after T-007: generated setters write one field, but `Tx::update` (used for RNG streams in `Tx::draw_die`, and by `Tx::insert` when the key already exists) writes a whole row, and the RNG stream rows are not `Tracked`.

## Decision

1. `PatchOp::Set` carries `field: Option<FieldKey>`. `Some(f)` is one field of a `Tracked` row; its `value` and `prev` are that field's postcard bytes. `None` is a whole row, as before.
2. `FieldKey` is a `u16` newtype in declaration order (see ADR-0061). It is part of the patch format and never renumbered.
3. Undo and replay of a field op call `Tracked::set_field_bytes`; a whole-row op still replaces the row.
4. `Create`, `Delete` and `Tile` are unchanged.

Provisional: the owner may prefer a separate `SetField` variant, or dropping whole-row writes entirely (which would need `Rng` to become `Tracked`). This shape is the smallest change and needs no new variant.

## Consequences

- One setter call is one `Set` op with a field, so undo and network deltas can name the field that changed.
- Patches are not saved yet, so the new field does not change any stored format. Once patches are logged, `FieldKey` numbers join the save format.
- The state hash is unchanged: patches are not part of the canonical state bytes.
