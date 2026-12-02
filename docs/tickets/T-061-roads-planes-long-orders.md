# T-061: Roads, plane crossing and long-running unit orders
Status: ready
Epic: World and setup
Depends on: T-031, T-059
Architecture: §9 Map, §3 Commands and events
Requirements: WLD-03, WLD-07, TRN-02, UNT-07
Tests: AT-WLD-03, AT-WLD-06, AT-TRN-02, AT-UNT-07 (rest except Meld/Build)

## Goal
Roads change movement, units cross planes at linked sites, and orders run across turns.

## Scope
- Road and enchanted-road flags with half-point costs from data.
- Plane change through a cleared portal site (`UnitMove` with a plane step).
- Orders Patrol, Build Road (multi-turn, unit capability from a grant), Purify (removes a tile flag), Disband; turn-start continuation; unit cycle skips ordered units.

## Acceptance criteria
- [ ] AT-WLD-03: a unit on a cleared linked site appears at the same x/y on the other plane.
- [ ] AT-WLD-06: road 1/2 MP, enchanted road 0 MP.
- [ ] AT-TRN-02: a road-building unit keeps working for 3 turns without input and is skipped by the unit cycle.
- [ ] AT-UNT-07 remaining orders accepted and executed (Meld and Build are in T-062 and T-068).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
