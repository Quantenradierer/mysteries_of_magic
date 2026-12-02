# T-030: New game: setup, seats, capital from data, calendar and turn start
Status: ready
Epic: Vertical slice
Depends on: T-029
Architecture: §7 Turns and multiplayer ("Classic turn pipeline": turnStart), §12 Persistence (`GameSetup`)
Requirements: SET-15, WLD-27 (mechanic), TRN-01
Tests: AT-SET-17 (mechanic form), AT-TRN-01

## Goal
Create a playable game from a `GameSetup`: seats, wizards, a capital per wizard built from content, and a calendar.

## Scope
- `GameSetup { seed, seats, wizards, map params, options, debug }`; `new_game(setup, rules)` runs the generator and places capitals on valid land at a minimum distance.
- Capital spec from `ruleConstants.startingCity` (population, farmers, starting buildings, starting units, fortress flag) in test content.
- `turnStart` phase: turn counter, movement reset; `calendar` stat (month/year from turn and a start year in data).

## Out of scope
- New-game options beyond seats and map size (T-056).

## Acceptance criteria
- [ ] AT-SET-17 mechanic: every capital has the fortress flag, the configured population, the configured starting buildings and two starting units (scenario).
- [ ] AT-TRN-01: after 13 ended turns the date reads the start month one year later (scenario; month names are i18n keys).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Source AT-SET-17 names original buildings; the scenario uses test content IDs.
