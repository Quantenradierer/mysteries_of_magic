# ADR-0240: portal edge cost, link input shape and the portal-aware heuristic

Status: proposed (provisional, written by T-012a)

## Context

Architecture §9 says search is A* "with a wrap-aware heuristic and portal edges", and WLD-19 says units may move between planes through cleared towers. It does not say what a portal costs, how the caller hands portals to `mom-map` (which may not read sites, ADR-0080), whether the landing tile must be enterable, or how the heuristic stays admissible when a route uses several portals.

## Decision

1. **Portal cost is per profile, in half points**, set with `CostTable::set_portal_cost(profile, cost)`. A profile with no portal cost has `IMPASSABLE` and cannot use portals. The cost is copied into the `CostLayer` at build. The landing tile's terrain is not charged.
2. **Input shape:** `PortalLink { from: TileRef, to: TileRef }`, one-way, passed in as a slice. `mom-map` reads no sites; the caller maps `portals_at` to links. Links are sorted and de-duplicated inside the search, so the caller's order does not matter. Links whose ends are off the map, or whose landing the profile cannot enter, are ignored.
3. **Landing must be enterable** for the profile (cost not `IMPASSABLE`). This keeps "every tile reached is passable" true. It is the stricter of the two readings the docs allow, and can be relaxed later.
4. **Heuristic:** a shortest path over the goal and the portal ends, where grid legs cost their straight-line lower bound and each portal costs the portal cost. The heuristic at a tile is the minimum over those nodes of the bound from the tile plus that node's guide cost. A simpler "best single portal" bound is not admissible when a route chains portals, so it is not used.
5. **Same-tile and multiple links** are allowed; the search and `path_cost` take the cheaper of a grid step and a portal step between the same two tiles.

## Consequences

- `find_path` and `path_cost` keep their signatures and mean "no portals". The portal versions are `find_path_with_portals` and `path_cost_with_portals`.
- The guide costs `O(links²)` per search. Fine for a few towers; revisit with HPA* (T-117).
- The owner should confirm the per-profile cost, the landing rule and the input shape. Until then the cost value is whatever the caller sets; content (T-016) decides it.
