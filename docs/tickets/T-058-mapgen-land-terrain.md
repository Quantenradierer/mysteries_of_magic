# T-058: Map generator I: landmasses, terrain, climate, both planes
Status: ready
Epic: World and setup
Depends on: T-056, T-029
Architecture: §9 Map ("Map generators")
Requirements: WLD-01, WLD-22, WLD-23, SET-04
Tests: AT-SET-05, AT-WLD-15 (partial)

## Goal
The base generator builds land and terrain for any number of planes and any size, in a logged step order.

## Scope
- `base` generator in `mom-rules-classic` with parameters from content: plane list, land share per land-size option, terrain and climate tables.
- Steps: landmasses, base terrain, climate terrain; progress callback; step-order debug log.
- Works for 60 × 40 up to 240 × 160.

## Out of scope
- Sites, cities, specials, rivers (T-059, T-060).

## Acceptance criteria
- [ ] AT-SET-05: land share per land size within the configured band (seeded, 20 maps each).
- [ ] AT-WLD-15 (partial): debug log shows steps in the configured order.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
