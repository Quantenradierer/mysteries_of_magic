# T-012: mom-map: movement profiles, cost layers in half points, A* with wrap
Status: done
Epic: Core foundations
Depends on: T-011, T-011b
Architecture: §9 Map ("Pathfinding and vision")
Requirements: WLD-06, WLD-07
Tests: AT-WLD-05 (unit form with test terrain), new pathfinding tests

## Goal
Movement costs from rules data and a deterministic shortest-path search.

## Scope
- Movement profiles (walking, forester-like, mountaineer-like, swimming, sailing, flying) as content-defined keys; costs in half movement points so 1/2 and 0 stay integers.
- One `Vec<u8>` cost layer per profile in use, derived from terrain; refresh only tiles touched by patches (`CostLayer::refresh`).
- A* with a wrap-aware heuristic, deterministic tie-breaking (ends in tile index).
- `path_cost(map, layer, path)` for validation.

## Out of scope
- HPA* and Dijkstra maps for large maps (T-117).
- Portal edges in the search and in `path_cost`: split to T-012a.
- Cost layers kept as state instead of derived (the quirk `classic.terrain-change-keeps-move-cost`): split to T-012b (storage) and T-012c (quirk switch).

## Acceptance criteria
- [x] AT-WLD-05 mechanic: with test terrains costing 1 / 2 / 3, a walking unit pays those; a profile with a forest discount pays 1 in forest.
- [x] Same path returned natively and in WASM for a seeded random map (test with a hash of the path list): pinned in `tests/path.rs` and `tests/wasm.rs`.
- [x] Golden hashes unchanged (no `mom-core` state change; `fixtures/golden-replay.json` untouched).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Costs come from a `tile.moveCost` stat once T-016 lands; until then read them from a table passed in (`CostTable`). Open choices (sentinel, search placement) are in ADR-0210.
Roads (WLD-07: 1/2 MP, enchanted 0) are not in this ticket; they need a road flag in the cost lookup and land with unit moves (T-031).
