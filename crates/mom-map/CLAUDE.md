# mom-map

Map planes and flat tile layers: `PlaneDef` and `MapState` (`map.rs`), `TileRef` and wrap-aware steps (`plane.rs`). Architecture §9.

- `no_std` + `alloc`, no I/O, no floats. Depends on `serde` only; `mom-core` embeds the map in `GameState` (ADR-0080).
- Index = offset[plane] + y × width + x. Offsets are derived from the plane list, never stored.
- Core layer element types are fixed width: terrain and special `u8`, flags `u16`, site `u32`. Mod layers (`MapState::ext`, `Layer`, `add_ext_layer`) are fixed width per layer and must match `total_tiles()`; tile writes to them through `Tx` are not yet exposed (T-019/T-020).
- Core layers are written only through `mom-core`'s `Tx::set_tile`, which records the patch. `MapState::write` is the raw write; it exists for `Tx` and patch apply/undo only.
- Per-seat fog (WLD-04): explored and visible are one bit per seat in a `u32` per tile; remembered terrain is one `u8` layer per seat slot. Seat slots are fixed at `MapState::with_seats` (at most 32) and written only through `Tx::set_fog` (`MapState::write_fog` is the raw write). ADR-0110.
- Plane sizes are checked at construction: 1..=240 × 1..=160. A plane's ID is its position in the list.
- Each plane wraps by its own flags. `step` returns `None` when a non-wrapping edge would be crossed.
- Search (`path.rs`) is pure over `MapState` and a `CostLayer`. Portals are `PortalLink`s passed in by the caller; `mom-map` never reads sites (ADR-0080). Portal cost is per profile in half points (ADR-0240).
- Movement-cost layers kept as state (`MapState::move_costs`, WLD-08, T-012b) are serialised with the map and written only through `Tx::set_move_costs` (ADR-0260).
