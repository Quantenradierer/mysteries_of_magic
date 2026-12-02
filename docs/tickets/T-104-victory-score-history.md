# T-104: Victory, defeat, score and history
Status: ready
Epic: Events and victory
Depends on: T-087
Architecture: §7 Turns and multiplayer (victory checks as hooks), §12 Persistence ("Settings and Hall of Fame")
Requirements: WIN-01, WIN-02, WIN-03, WIN-05, WIN-07
Tests: AT-WIN-01, AT-WIN-02, AT-WIN-04

## Goal
The game ends on conquest, the ultimate spell or elimination, with a score from data and a recorded history.

## Scope
- Victory and defeat checks on `city.captured` and `phase.spellCasting`; per-seat outcome in multiplayer (game continues while two or more remain); `game.ended` event.
- Score rule from data terms (fame, spells, population, defeated wizards, turn term, difficulty percentage).
- `history` phase recording each wizard's power-related stats per turn.

## Acceptance criteria
- [ ] AT-WIN-01: capturing the last rival city ⇒ victory event and score.
- [ ] AT-WIN-02: losing the last city ⇒ defeat event.
- [ ] AT-WIN-04 mechanic: Normal, turn 300, fame 20, 60 spells, population 40, 2 defeated, fortress kept ⇒ 1,620 (20%) with the data terms.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
