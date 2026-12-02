# T-010: mom-map: N planes × W × H layers, wrap, indexing, size limits
Status: ready
Epic: Core foundations
Depends on: T-006
Architecture: §9 Map
Requirements: WLD-02, NFR-01 (map size)
Tests: AT-WLD-02, new unit tests

## Goal
Flat struct-of-arrays map storage for any number of planes and any size up to 240 × 160, with per-plane wrap rules.

## Scope
- New crate `crates/mom-map` (`no_std`, `CLAUDE.md`).
- `PlaneDef { id, key, width, height, wrap_x, wrap_y, temporary }`; `MapState` layers (`terrain`, `flags`, `special`, `site`), `ext` mod layers; index = offset[plane] + y × width + x.
- Neighbour and step functions honouring wrap; `TileRef { plane, x, y }`.
- Tile writes only through `Tx::set_tile` (patch op `Tile`).
- Reject plane sizes over 240 × 160 at setup.

## Out of scope
- Fog and portals (T-011), movement costs (T-012), generation (T-029, T-058).

## Acceptance criteria
- [ ] AT-WLD-02 as a unit-level test: stepping east from x = 59 on a 60-wide plane gives x = 0; stepping north from y = 0 is refused.
- [ ] Index round trip tests for 1, 2 and 3 planes of different sizes.
- [ ] A 2 × 240 × 160 map allocates and hashes (test, no timing assertion).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Keep layer element types fixed-width (`u8`, `u16`, `u32`).
