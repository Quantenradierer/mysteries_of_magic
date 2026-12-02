# T-012a: mom-map: portal edges in A* and path_cost
Status: done
Epic: Core foundations
Depends on: T-012
Architecture: §9 Map ("Pathfinding and vision")
Requirements: WLD-19 (portal data), WLD-06
Tests: new pathfinding tests with portal links

## Goal
A portal is a search edge: standing on its `from` tile moves a unit to `to` for a fixed cost.

## Scope
- `PortalLink { from, to }` passed in by the caller. `mom-map` does not read sites; the caller maps `GameState::portals_at` to links (ADR-0080 keeps `mom-map` free of `mom-core`).
- `CostTable::portal_cost` in half points; the landing tile's terrain is not charged.
- A* takes portal links as extra edges; the heuristic includes the best route through a portal (still admissible).
- `path_cost` accepts a step that is a portal link.

## Out of scope
- Deciding the portal cost from rules data (T-016).

## Acceptance criteria
- [x] A portal is taken for its portal cost and only from its `from` end.
- [x] A portal can lead to another plane.
- [x] A* cost matches brute-force Dijkstra on seeded random maps with portals.
- [x] Golden hashes unchanged.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The portal cost value and the link input shape are a proposed ADR-0240 for the owner (provisional; written in place of the 0211 number in the first draft).
