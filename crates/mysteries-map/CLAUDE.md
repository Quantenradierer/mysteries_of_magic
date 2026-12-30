# mysteries-map

Map planes and flat tile layers: `PlaneDef` and `MapState` (`map.rs`), `TileRef` and wrap-aware steps (`plane.rs`). Architecture §9.

- `no_std` + `alloc`, no I/O, no floats. Depends on `serde` only; `mysteries-core` embeds the map in `GameState`.
- Index = offset[plane] + y × width + x. Offsets are derived from the plane list, never stored.
- Core layer element types are fixed width: terrain and special `u8`, flags `u16`, site `u32`. Mod layers (`MapState::ext`, `Layer`, `add_ext_layer`) are fixed width per layer and must match `total_tiles()`; tile writes to them through `Tx` are not yet exposed (T-019/T-020).
- Core layers are written only through `mysteries-core`'s `Tx::set_tile`, which records the patch. `MapState::write` is the raw write; it exists for `Tx` and patch apply/undo only.
- Per-seat fog (WLD-04): explored and visible are one bit per seat in a `u32` per tile; remembered terrain is one `u8` layer per seat slot. Seat slots are fixed at `MapState::with_seats` (at most 32) and written only through `Tx::set_fog` (`MapState::write_fog` is the raw write). design.
- Plane sizes are checked at construction: 1..=240 × 1..=160. A plane's ID is its position in the list.
- Each plane wraps by its own flags. `step` returns `None` when a non-wrapping edge would be crossed.
- Search (`path.rs`) is pure over `MapState` and a `CostLayer`. Portals are `PortalLink`s passed in by the caller; `mysteries-map` never reads sites. Portal cost is per profile in half points.
- Large maps (`total_tiles() > HPA_TILE_THRESHOLD = 8_192`, above core 2 × 60 × 40) route automatically through 16 × 16 cluster HPA* (`hpa.rs`, `HpaGraph`, wrap-aware, portals, exact A* cost, incremental `refresh_tiles`; T-117). Multi-target AI-wide queries use `DijkstraMap` (`dijkstra.rs`, O(1) per source, exact A* cost; T-117b).
- Movement-cost layers kept as state (`MapState::move_costs`, WLD-08, T-012b) are serialised with the map and written only through `Tx::set_move_costs`.
- Flag bits live in `mysteries_map::flag` (ROAD, ENCHANTED_ROAD, CORRUPTED; design). `CostLayer::set_cost` overlays one tile's cost; `mysteries-core::move_costs` decides the value.
