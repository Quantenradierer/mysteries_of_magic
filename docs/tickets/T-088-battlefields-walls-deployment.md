# T-088: Battlefields: terrain, city walls, structures, deployment
Status: ready
Epic: Tactical and strategic combat
Depends on: T-072, T-036
Architecture: §10 Tactical combat ("Pluggable parts": battlefield generator, deployment)
Requirements: CMB-01, CMB-12, CMB-14, CMB-20, CMB-21
Tests: AT-CMB-01, AT-CMB-13, AT-CMB-19

## Goal
Battlefields reflect the contested tile: city areas with walls and buildings, central structures, terrain move costs and full deployment rules.

## Scope
- `battlefield` content kind and generator: terrain layers, city block with walls when the city has a walls building, central structure for sites; combat move cost per cell from data.
- Wall defence bonus for defenders on wall cells, extra city-battle defence from data, wall breach by an ability with a chance.
- Rule function `combat.deploy`: 3 rows × 4 slots, melee in front, the many-ranged rule, defenders in the centre skipping wall cells.

## Acceptance criteria
- [ ] AT-CMB-01: walled city on hills ⇒ configured grid, hills terrain, city area with walls.
- [ ] AT-CMB-13: defender on a wall cell gets the wall bonus plus the configured city bonus; a breaching attack breaks an adjacent wall about 50% of the time.
- [ ] AT-CMB-19: 6 ranged + 1 melee attackers ⇒ 3 in front (melee + 2 ranged with best melee), 4 behind.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
