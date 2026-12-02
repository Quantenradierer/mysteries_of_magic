# ADR-0110: fog layers as per-seat slots in mom-map; vision sources supplied by the caller

Status: proposed (provisional, written by T-011)

## Context

Architecture §9 names per-seat `explored` bits, per-seat `visible` bitmaps and per-seat `remembered` terrain (WLD-04), with up to 32 seats. It does not say how many seat slots a map has, how the layers are stored, or where vision sources come from. Seats are not built yet (T-008a), units have no owner or vision radius (T-013, T-031), and mom-map must not depend on mom-core (ADR-0080).

## Decision

1. **Seat slots are fixed when the map is made** (`MapState::with_seats`, at most 32). A map with no slots has no seat fog. Setup (T-030) chooses the count. Nothing grows a seat later, so no lazily created layer has to be patched.
2. **Explored and visible are one bit per seat in a `u32` per tile.** One fixed-width cell per tile; a seat is a bit position.
3. **Remembered terrain is one `u8` layer per seat slot**, allocated with the map. It costs one byte per tile per seat (about 115 KB per seat on the largest plane), as §9 expects.
4. **Fog writes go through `Tx::set_fog`** as `PatchOp::Fog` (one cell, with previous value), so fog is patched, hashed and undone like other map data.
5. **Vision sources are passed in by the caller** (`stamp_vision(tx, seat, &[VisionSource])`, T-011a). Mom-core does not read units or cities for vision until they have owners and radii. This keeps the stamp independent of the unit model.

## Consequences

- `GameState` serialises the fog layers, so golden hashes moved; re-recorded in T-011.
- The stamp scans every tile for a seat's visible bits. Fine for classic maps; index it if the T-116 budgets say so.
- The owner should confirm the seat-slot count and the caller-supplied sources. If vision should instead come from a rules query over units and cities, the stamp changes and this ADR is superseded.
