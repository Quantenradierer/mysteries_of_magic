# T-099: AI economy planner and auto city production
Status: ready
Epic: Diplomacy and AI
Depends on: T-098, T-097, T-068, T-070
Architecture: §8 AI architecture ("Classic AI and modded AI": city production)
Requirements: AI-02, AI-06, CTY-14
Tests: AT-AI-04

## Goal
AIs expand and build by utility scoring weighted by their objective; humans can hand city production to the same planner.

## Scope
- Build scoring over `city.buildList` with objective weights; settler production and site choice; tax and power split choices.
- Auto-production toggle per human city/wizard: planner suggestions applied in a `grandVizier`-style phase.

## Acceptance criteria
- [ ] AT-AI-04: 100 seeded games, settler-weighted vs building-weighted profiles ⇒ the first builds about twice as many settlers by turn 50 (nightly if slow).
- [ ] Auto-production scenario: a human city with the toggle on picks production at end of turn.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
