# T-103: Event effects with test events
Status: ready
Epic: Events and victory
Depends on: T-102, T-065
Architecture: §5 Rules engine (conditions)
Requirements: EVT-05, EVT-06, EVT-07, CTY-09
Tests: AT-EVT-04, AT-EVT-05, AT-EVT-06, AT-EVT-07 (mechanic forms)

## Goal
Test events cover every effect family the base content will need.

## Scope
- Test events: gold loss as a rounded percentage, gold gift, population loss condition with per-turn chance and floor, rebellion (city turns neutral, summoned units leave), remove-all-globals (fires only if one exists), timed realm-power condition, minimum-turn event.

## Acceptance criteria
- [ ] AT-EVT-04 mechanic: a minimum-turn-150 event is rejected on 149, allowed on 150.
- [ ] AT-EVT-05 mechanic: gold 1,000 ⇒ loses 300–500 in multiples of 10.
- [ ] AT-EVT-06 mechanic: population 10 ⇒ 90% loss chance per turn, never below 2, ends only after turn 4.
- [ ] AT-EVT-07 mechanic: remove-all-globals rejected when none exist.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
