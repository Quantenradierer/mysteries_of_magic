# T-102: Random event framework
Status: ready
Epic: Events and victory
Depends on: T-084, T-023
Architecture: §5 Rules engine (worked example 3), §7 Turns and multiplayer (events phase)
Requirements: EVT-01, EVT-02, EVT-03, EVT-04, EVT-08
Tests: AT-EVT-01, AT-EVT-02, AT-EVT-03

## Goal
Events are content records checked once per turn on the `events` stream, with conditions as entities.

## Scope
- `event` content kind: kind (instant or condition), weight, good/bad, victim rule, exclusivity group, minimum turn, effects and end trigger.
- `events` phase: fire chance rising with turns since the last event (difficulty factors), no events in the first N turns after start or load, pick type (retries), victim lottery weighted by a wizard-strength stat.
- Random-events option (off disables for the rest of the game).

## Acceptance criteria
- [ ] AT-EVT-01: Normal, 20 turns since the last event, 10,000 checks ⇒ about 15 / 512.
- [ ] AT-EVT-02: no event in the 5 turns after loading.
- [ ] AT-EVT-03: the strongest wizard is the most frequent bad-event victim over 1,000 forced events.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
