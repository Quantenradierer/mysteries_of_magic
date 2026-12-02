# T-011: mom-map: portals, per-seat explored and visible bitmaps, remembered terrain, vision
Status: ready
Epic: Core foundations
Depends on: T-010
Architecture: §9 Map ("Links between planes are data", "Pathfinding and vision")
Requirements: WLD-04, WLD-03 (portal data)
Tests: AT-WLD-04 (unit form)

## Goal
Fog of war and plane links as map data, ready for the view filter.

## Scope
- Portal site entities linking `(plane, x, y)` ↔ `(plane, x, y)`; a query `portals_at(tile)`.
- `explored` bit per seat (up to 32 seats), `visible` bitmap per seat recomputed by stamping vision radii of units, cities and effects; `remembered` terrain per seat for explored-but-unseen tiles.
- `stamp_vision(seat)` called after moves; writes through `Tx` so it is patched and hashed.

## Out of scope
- The seat view projection over entities (T-024).

## Acceptance criteria
- [ ] AT-WLD-04 (unit form): unexplored tiles report "unknown"; a tile seen then left shows its terrain at the time it was last seen even after it changes.
- [ ] Vision radius test on a wrapped edge.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
32 seats is enough for 14 wizards plus neutral and observers.
