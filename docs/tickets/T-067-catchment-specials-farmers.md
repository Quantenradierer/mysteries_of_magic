# T-067: City catchment, terrain specials and farmer minimum
Status: ready
Epic: Economy and cities
Depends on: T-033, T-060
Architecture: §5 Rules engine
Requirements: CTY-03, CTY-06, WLD-09, WLD-10
Tests: AT-CTY-03, AT-CTY-06, AT-WLD-07 (mechanic forms)

## Goal
A city's catchment shape, its specials and its food set its limits and bonuses.

## Scope
- Catchment shape from data (default 5 × 5 minus corners), excluded tile flags (for example corrupted), shared tiles.
- `city.maxSize` from catchment food with cap from data.
- Specials as providers of modifiers to the city whose catchment holds them; buildings that scale special yields (rounding from data).
- Farmer minimum to feed the city; `CitySetFarmers` below it is rejected.

## Acceptance criteria
- [ ] AT-CTY-03: max size = half the catchment food, ≤ cap.
- [ ] AT-CTY-06: dropping farmers below the minimum is refused.
- [ ] AT-WLD-07 mechanic: a gold special gives +5, a guild-type building makes it +7 (50% more, rounded down).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
