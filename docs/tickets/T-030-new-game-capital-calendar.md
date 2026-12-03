# T-030: Calendar and turn start: the turn-start phase and the date
Status: done
Epic: Vertical slice
Depends on: T-029
Architecture: §7 Turns and multiplayer ("Classic turn pipeline": turnStart), §12 Persistence (`GameSetup`)
Requirements: TRN-01
Tests: AT-TRN-01 (scenario)

## Goal
The turn-start phase moves the turn counter on, and the date reads from the turn: a calendar with a start year in content.

## Scope
- `turnStart` phase: the rule `classic:turnStart` moves the turn counter on by one. It is the last phase of the test pipeline, so the next turn begins once it has run.
- Calendar: `mom-rules-classic::calendar::date(turn, start_year)` gives the year and month index (0 = January; month names are i18n keys). The start year is `calendarStartYear` in the test `ruleConstants`.

## Out of scope
- New game, seats, wizards and capitals from `GameSetup` (T-030a).
- Movement reset in turnStart (units have no moves yet; T-031).
- Calendar as a registered stat with explain (waits for the phase and rule registration of T-029b and the stats of T-015).
- New-game options beyond seats and map size (T-056).

## Acceptance criteria
- [x] AT-TRN-01: after 13 ended turns the date reads the start month one year later (scenario; month names are i18n keys).
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from the original T-030 on the branch `t-030-new-game`: the capital and new-game part is T-030a. The EndTurn command still moves the turn on as well; the host's pipeline path is the one the turn-start phase covers.
