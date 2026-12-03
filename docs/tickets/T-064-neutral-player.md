# T-064: Neutral player: neutral cities, raiders, rampaging monsters
Status: ready
Epic: World and setup
Depends on: T-060, T-063, T-034, T-023a
Architecture: §8 AI architecture ("Neutral player"), §7 Turns and multiplayer (aiTurn window)
Requirements: WLD-21, WLD-39, WLD-40, WLD-41, WLD-42, WLD-43, AI-04
Tests: AT-WLD-24, AT-WLD-25

## Goal
A separate neutral controller grows neutral cities and spawns raiders and monsters by data-driven accumulators.

## Scope
- Neutral seat with its own controller run by the host inside the AI window.
- Rules (in the core): raider and monster accumulators, thresholds by difficulty, spawn site choice, party size and composition formulas; neutral garrison disbanding and half-rate growth with a cap.
- Neutral client: moves spawned stacks toward the nearest wizard city on the same landmass.

## Acceptance criteria
- [ ] AT-WLD-24: Normal, turn 60, neutral city with 6 units, accumulator 29 ⇒ 2 raiders next to it on spawn; garrison unchanged.
- [ ] AT-WLD-25: accumulator set at the end of turns 49 and 50 ⇒ reset without spawn on 49, stack from a lair on 50.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
