# T-030a: New game: GameSetup, seats, capital from data
Status: ready
Epic: Vertical slice
Depends on: T-030, T-029b
Architecture: §7 Turns and multiplayer ("Classic turn pipeline"), §12 Persistence (`GameSetup`), §9 (map generators)
Requirements: SET-15, WLD-27 (mechanic)
Tests: AT-SET-17 (mechanic form)

## Goal
Create a playable game from a `GameSetup`: seats, wizards, a capital per wizard built from content.

## Scope
- `GameSetup { seed, seats, wizards, map params, options, debug }`; `new_game(setup, rules)` runs the generator and places capitals on valid land at a minimum distance (ADR-0550: a setup step through `transact`).
- Capital spec from `ruleConstants.startingCity` (population, farmers, starting buildings, starting units, fortress flag) in test content. The capital fields go on `City`.
- Movement reset in turnStart is T-031's; the turn counter is done (T-030).

## Out of scope
- New-game options beyond seats and map size (T-056).

## Acceptance criteria
- [ ] AT-SET-17 mechanic: every capital has the fortress flag, the configured population, the configured starting buildings and two starting units (scenario).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Source AT-SET-17 names original buildings; the scenario uses test content IDs. The capital spec does not fit `ruleConstants` (integers only): it needs its own content record kind, a schema decision for this ticket.
