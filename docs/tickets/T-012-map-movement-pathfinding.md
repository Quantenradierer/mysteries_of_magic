# T-012: mom-map: movement profiles, cost layers in half points, A* with wrap and portals
Status: ready
Epic: Core foundations
Depends on: T-011, T-011b
Architecture: §9 Map ("Pathfinding and vision")
Requirements: WLD-06, WLD-07
Tests: AT-WLD-05 (unit form with test terrain), new pathfinding tests

## Goal
Movement costs from rules data and a deterministic shortest-path search.

## Scope
- Movement profiles (walking, forester-like, mountaineer-like, swimming, sailing, flying) as content-defined keys; costs in half movement points so 1/2 and 0 stay integers.
- One `Vec<u8>` cost layer per profile in use; refresh only tiles touched by patches; an option to keep cost layers as state instead of derived.
- A* with a wrap-aware heuristic, portal edges, deterministic tie-breaking (ends in tile index).
- `path_cost(profile, path)` for validation.

## Out of scope
- HPA* and Dijkstra maps for large maps (T-117).

## Acceptance criteria
- [ ] AT-WLD-05 mechanic: with test terrains costing 1 / 2 / 3, a walking unit pays those; a profile with a forest discount pays 1 in forest.
- [ ] Same path returned natively and in WASM for a seeded random map (test with a hash of the path list).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Costs come from a `tile.moveCost` stat once T-016 lands; until then read them from a table passed in.
