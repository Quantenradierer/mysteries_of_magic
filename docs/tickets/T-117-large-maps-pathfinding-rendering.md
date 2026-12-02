# T-117: Large maps: HPA*, Dijkstra maps, rendering at 240 × 160
Status: ready
Epic: Performance
Depends on: T-116, T-060
Architecture: §9 Map ("Search"), §14 Performance targets
Requirements: NFR-01 (map size), NFR-04
Tests: new benchmarks, AT-MP-09 (performance side)

## Goal
Pathfinding and rendering stay within budget on 2 × 240 × 160 maps.

## Scope
- HPA* with 16 × 16 clusters (wrap-aware, portals) used above a size threshold; Dijkstra maps per target for AI-wide queries; results identical in cost to A*.
- Renderer chunk culling and texture budget for large maps; 60 fps pan/zoom target measured in a browser benchmark.

## Acceptance criteria
- [ ] HPA* path costs equal A* on 1,000 random queries.
- [ ] Move-command benchmark on 2 × 240 × 160 within the §14 target.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
