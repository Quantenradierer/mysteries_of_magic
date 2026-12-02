# T-034: City build orders and the cities and gold phases
Status: ready
Epic: Vertical slice
Depends on: T-033, T-023
Architecture: §7 Turns and multiplayer ("Classic turn pipeline")
Requirements: CTY-11 (buildings and units), ECO-01, ECO-06 (growth)
Tests: new scenarios

## Goal
Cities build things and grow, and wizards earn gold, at end of turn.

## Scope
- `CitySetBuild { city, item }` (building or unit from content; prerequisites checked), `CitySetFarmers`.
- `gold` phase: city gold into the wizard's reserve.
- `cities` phase: production accumulates; completion creates the building or unit (unit appears in the city); population points accumulate and population rises.
- Events for completion and growth.

## Out of scope
- Housing, trade goods, buying and selling (T-070); upkeep (T-066).

## Acceptance criteria
- [ ] Scenario: a building costing N completes after ceil(N / production) turns and its effects apply next turn.
- [ ] Scenario: population rises when accumulated points reach the content threshold.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
