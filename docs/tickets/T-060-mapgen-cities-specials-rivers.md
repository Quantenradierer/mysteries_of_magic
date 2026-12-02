# T-060: Map generator III: capitals, neutral cities, specials, roads, rivers
Status: ready
Epic: World and setup
Depends on: T-059
Architecture: §9 Map
Requirements: WLD-20, WLD-27, WLD-28, WLD-29, WLD-30, NFR-01
Tests: AT-WLD-14, AT-WLD-16, AT-WLD-17, AT-MP-09

## Goal
Finish the world: capitals, neutral cities, specials, roads and rivers, then initial exploration.

## Scope
- Capital placement with distance and site-size rules; neutral cities (count, spacing, population formula, starting buildings and garrison by population from data).
- Terrain specials from per-terrain tables; roads; rivers; terrain shuffle; movement maps; exploration around capitals.

## Acceptance criteria
- [ ] AT-WLD-14 mechanic: neutral city count, spacing and population follow the data.
- [ ] AT-WLD-16: capitals at least the configured distance apart (4 opponents).
- [ ] AT-WLD-17: specials per terrain within 3 points of the table over 100 maps (nightly if slow).
- [ ] AT-MP-09: a 120 × 80 game has both planes at that size, wrapping east–west, with towers, nodes, lairs and neutral cities.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
