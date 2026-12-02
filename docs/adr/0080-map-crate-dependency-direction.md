# ADR-0080: mom-map holds the map data, below mom-core

Status: proposed (provisional, written by T-010)

## Context

Architecture §15 lists `crates/mom-map` as depending on `mom-core`, and `GameState` holds the map (§2, `pub map: MapState`). Both cannot hold at once: if `mom-map` depends on `mom-core` and `mom-core` embeds `MapState`, the crates are circular. T-010 asks for a new `mom-map` crate that owns `PlaneDef`, `MapState` and the layers, with tile writes through `Tx::set_tile` in `mom-core`.

## Decision

1. **`mom-map` depends on `serde` only** and contains the map data (planes, layers, indexing), geometry (wrap-aware `step`, `neighbours`) and size checks. It knows nothing about commands, patches or `Tx`.
2. **`mom-core` depends on `mom-map`** and embeds `mom_map::MapState` in `GameState::map`. `Tx::set_tile` and `PatchOp::Tile` stay in `mom-core`, so every write is still recorded and reversible.
3. **Plane IDs are their position** in the plane list and fit in `u8`, matching `Unit.plane: u8` in §2. Offsets are derived from the list, not stored.
4. **Core layer element widths are fixed**: terrain and special `u8`, flags `u16`, site `u32`. The patch op carries values as `u32` so one op covers all four.

Provisional: §15 may be the intended direction, with the map logic living in a later crate that depends on `mom-core` (for example for A\* and vision, which do need `Tx` or state). The most reversible choice is the one above, because the data crate stays free of simulation types. Moving A\* and vision to a crate above `mom-core` (T-011, T-012) does not need this decision reversed.

## Consequences

- `mom-core` gained a dependency on `mom-map`, and its golden hashes were re-recorded (the state now serialises the plane list).
- `mom-map` can be tested without `mom-core` (`crates/mom-map/tests/map.rs`).
- Mod layers are split off to T-010a. Tile writes to them through `Tx` are not yet exposed; T-019 or T-020 adds that when mods declare layers.
- The owner should confirm the §15 table or the direction above.
