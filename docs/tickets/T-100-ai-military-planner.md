# T-100: AI military planner
Status: ready
Epic: Diplomacy and AI
Depends on: T-099, T-094, T-063
Architecture: §8 AI architecture (military row)
Requirements: AI-02, AI-08, DIP-06
Tests: new AI scenarios

## Goal
AIs build armies, clear sites and attack according to hostility and strength.

## Scope
- Target selection by hostility level and strength ratio (data thresholds); stack assembly; site clearing by guardian estimate; garrison minimums.
- Raze-or-keep and retreat choices in the AI's own stream.

## Acceptance criteria
- [ ] Scenario: an "annoyed" AI attacks a weaker enemy stack but not a city with less than twice its garrison.
- [ ] Scenario: an AI clears a weak site near its city within N turns.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
