# T-011: mom-map: per-seat explored and visible masks, remembered terrain, fog patches
Status: done
Epic: Core foundations
Depends on: T-010
Architecture: §9 Map ("Vision is stamped", "Links between planes are data")
Requirements: WLD-04 (fog storage)
Tests: AT-WLD-04 (unit form, storage part), new unit tests

Split: the vision stamping (`stamp_vision`) moved to T-011a and portal ends to T-011b (see the index). This ticket is the map storage they both write.

## Goal
Per-seat fog as map data, written through `Tx` so it is patched and hashed.

## Scope
- `MapState` gains seat slots (up to 32) and per-seat fog: `explored` and `visible` as one bit per seat in a `u32` per tile, `remembered` as one terrain byte per tile for each seat slot.
- `MapState::disc(centre, radius)`: wrap-aware disc of tiles, each once.
- `MapState::seen_terrain(seat, index)`: unexplored is `None`; visible shows current terrain; explored-but-unseen shows the remembered terrain.
- `PatchOp::Fog` and `Tx::set_fog(tile, seat, layer, value)`, with inverse.

## Out of scope
- Stamping vision from sources (T-011a), portals (T-011b), the seat view projection (T-024).

## Acceptance criteria
- [x] AT-WLD-04 (unit form, storage): unexplored tiles report unknown; a tile seen then left keeps the terrain it had when last seen, after the terrain changes.
- [x] Disc of a vision radius on a wrapped edge reaches across the seam; no north-south wrap; a radius larger than the plane stays on it.
- [x] Fog writes are bounded by seat slots and value width; a rejected fog write records nothing; the patch inverse restores the hash.
- [x] Golden hashes re-recorded on purpose (see the fixture description): `MapState` serialises the new fog layers.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
32 seats is enough for 14 wizards plus neutral and observers. The seat slot count is fixed when the map is made (`MapState::with_seats`); `GameState::new` makes a map with none until setup (T-030) supplies seats. Decision: ADR-0110 (provisional).
