# T-011a: mom-core: stamp_vision for one seat, written through Tx
Status: ready
Epic: Core foundations
Depends on: T-011
Architecture: §9 Map ("Vision is stamped")
Requirements: WLD-04
Tests: AT-WLD-04 (unit form, vision part), new unit tests

## Goal
Recompute what a seat sees from vision sources, writing only the changes.

## Scope
- `mom-core::vision::stamp_vision(tx, seat, sources)`: sources are `VisionSource { tile, radius }` passed by the caller. Visible bits that flip, explored bits that turn on and remembered terrain on every tile seen now are written through `Tx::set_fog`.
- Unit and city tiles and spell effects are not read from state here: units have no owner or radius yet.
- Wrapped-edge vision test at the stamping level, and the AT-WLD-04 unit form with stamping (seen, changed, left, last-seen terrain).

## Out of scope
- Gathering sources from units, cities and effects (T-031 for units on move, with owners from T-008a and radii from T-013).
- Portals (T-011b).

## Acceptance criteria
- [ ] AT-WLD-04 (unit form, vision): a tile seen then left shows the terrain it had when last seen, even after it changes; unexplored reports unknown after stamping.
- [ ] Vision radius on a wrapped edge stamps across the seam.
- [ ] Restamping unchanged vision records no ops; each stamp's patch inverse restores the hash.
- [ ] Golden hashes unchanged
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The stamp scans every tile for the seat's visible bits, which is fine for classic maps and is the first thing to index if it shows up in T-116 benchmarks.
