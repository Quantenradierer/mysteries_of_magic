# mom-map

Map planes and flat tile layers: `PlaneDef` and `MapState` (`map.rs`), `TileRef` and wrap-aware steps (`plane.rs`). Architecture §9.

- `no_std` + `alloc`, no I/O, no floats. Depends on `serde` only; `mom-core` embeds the map in `GameState` (ADR-0080).
- Index = offset[plane] + y × width + x. Offsets are derived from the plane list, never stored.
- Core layer element types are fixed width: terrain and special `u8`, flags `u16`, site `u32`. Mod layers (T-010a) are not here yet.
- Core layers are written only through `mom-core`'s `Tx::set_tile`, which records the patch. `MapState::write` is the raw write; it exists for `Tx` and patch apply/undo only.
- Plane sizes are checked at construction: 1..=240 × 1..=160. A plane's ID is its position in the list.
- Each plane wraps by its own flags. `step` returns `None` when a non-wrapping edge would be crossed.
