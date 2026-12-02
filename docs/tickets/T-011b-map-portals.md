# T-011b: mom-core: portal ends as site entities, portals_at
Status: ready
Epic: Core foundations
Depends on: T-011
Architecture: §9 Map ("Links between planes are data")
Requirements: WLD-03, WLD-19 (portal data)
Tests: AT-WLD-04 (unit form, not needed here), new unit tests

## Goal
Plane links as map data: a portal end is a site entity on a tile that leads to another tile.

## Scope
- `Site` gains `plane` and `portal_to: Option<TileRef>`; the site position is `(plane, x, y)`.
- `Tx::create_portal(a, b)` creates both ends through `Tx` (IDs from `next_id`); rejected for a tile off the map, recording nothing.
- `GameState::portals_at(tile)`: the ends on a tile with their destinations, in ID order.

## Out of scope
- Plane crossing commands (T-061), tower placement (T-059).

## Acceptance criteria
- [ ] A portal created between two tiles is found from either end; `portals_at` on an empty tile is empty.
- [ ] A portal to a tile off the map is rejected and changes the hash nothing.
- [ ] Patch inverse restores the hash after a portal is created.
- [ ] Golden hashes unchanged (sites are empty in the golden replay)
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Each end is a separate row so a portal is two ordinary inserts and each end's inverse is plain.
