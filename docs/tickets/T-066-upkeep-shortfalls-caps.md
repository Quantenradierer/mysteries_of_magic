# T-066: Upkeep, food deficit, shortfalls and reserve caps
Status: ready
Epic: Economy and cities
Depends on: T-034, T-016a
Architecture: §5 Rules engine (worked example 5), §7 Turns and multiplayer (upkeep, caps phases)
Requirements: ECO-03, ECO-06, ECO-13, ECO-15, SYS-06
Tests: AT-ECO-03, AT-ECO-06, AT-ECO-13, AT-SYS-04

## Goal
Gold, food and mana upkeep as aggregate stats, with shortfall rules and end-of-turn caps.

## Scope
- `unit.upkeep.gold` (cost / divisor rounded up from data, per-unit overrides), `wizard.upkeep.units.gold` aggregate (fame reduction, floor 0), building upkeep, `wizard.upkeep.mana` aggregate.
- `upkeep` phase: pay from income then reserve; gold shortfall disbands normal units newest first (descending ID) and their passengers, never selling buildings; keeps heroes, summons and ships; events list losses. Rule profile decides who is floored at 0 instead.
- Food deficit: population shrinks by the data rate or units starve.
- `caps` phase: reserves capped from data (30,000).

## Acceptance criteria
- [ ] AT-ECO-03: building upkeep 5 + unit upkeep 3 ⇒ gold falls by 8 plus other upkeep.
- [ ] AT-ECO-06: a food deficit shrinks population or starves units.
- [ ] AT-ECO-13: gold 0, upkeep 10 ⇒ newest normal units disbanded until covered; no building sold; heroes, summons, ships kept; losses reported.
- [ ] AT-SYS-04: gold 29,990 + income 50 ⇒ 30,000.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
