# T-010a: mom-map: mod layers with fixed-width elements, sized to the map
Status: done
Epic: Core foundations
Depends on: T-010
Architecture: §9 Map ("Mods add layers")
Requirements: —
Tests: new unit tests

## Goal
Let mods add tile layers (`seasons:snow`, `tactics:height`) that are stored, sized and hashed like core layers.

## Scope
- `Layer` enum with `U8`, `U16`, `U32` storage (fixed width only).
- `MapState::ext: BTreeMap<String, Layer>`, included in the canonical bytes.
- `MapState::add_ext_layer(key, layer)`: the layer length must equal `total_tiles()`; otherwise `MapError::LayerLength`.

## Out of scope
- Writes to mod layers through `Tx` (a patch op for ext keys); T-019 or T-020 adds them once mods declare layers.
- Declaring layers in data (T-019).

## Acceptance criteria
- [x] A mod layer of the wrong length is refused; a matching one is stored and read back.
- [x] Adding a mod layer changes the map hash; removing it restores the previous hash.
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Added ADR-0160 (provisional): `String` keys, replacement on duplicate add. Golden hashes re-recorded (empty `ext` is a new postcard field).
Split out of T-010 to keep that branch within budget. Tile writes to mod layers through `Tx` are not yet in scope.
