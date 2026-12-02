# T-043: renderer: PixiJS map with chunks, fog, units and path preview
Status: ready
Epic: Vertical slice
Depends on: T-042
Architecture: §11 Presentation, §14 Performance targets ("Chunked rendering")
Requirements: UI-01 (map), WLD-04
Tests: Playwright smoke test

## Goal
Draw the seat's map from the store with fog, units and cities, redrawing only dirty chunks.

## Scope
- New package `packages/renderer` (`CLAUDE.md`), PixiJS v8.
- Terrain tiles in 16 × 16 chunks cached as textures; fog from explored/visible layers; unit and city sprites from skin keys; wrap-around scrolling; selection highlight.
- Path preview by asking the core Worker for a path and its cost.

## Out of scope
- Minimap and plane button (T-106).

## Acceptance criteria
- [ ] Playwright: after a move, the expected chunk redraw count is reported via a debug hook; fog hides unexplored tiles.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
