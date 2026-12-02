# T-069: Build list filtering and races as data
Status: ready
Epic: Economy and cities
Depends on: T-034
Architecture: §6 Mod system ("Validator": prerequisite cycles)
Requirements: CTY-12, CTY-16, CTY-17
Tests: AT-CTY-11, AT-CTY-13, AT-CTY-14 (mechanic forms)

## Goal
What a city may build follows prerequisites, race allow-lists and terrain needs, all in data.

## Scope
- Building fields: cost, upkeep, prerequisites, race allow/deny list, terrain requirement (for example adjacent water), replaces.
- Race fields: growth modifier, building list, unit roster, food/production/power traits.
- `city.buildList` query used by validation and UI.

## Acceptance criteria
- [ ] AT-CTY-11 mechanic: an inland city cannot build a building that needs water.
- [ ] AT-CTY-13 mechanic: a race with a deny-list does not see those buildings.
- [ ] AT-CTY-14 mechanic: two test races with different traits show the expected differences in growth, power and roster.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The source ATs compare with the original races table; that comparison moves to the base content pack (T-124).
