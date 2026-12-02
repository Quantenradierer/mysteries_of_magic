# T-050: Simultaneous turns: conflict rules and until-contact mode
Status: ready
Epic: Multiplayer v1
Depends on: T-049
Architecture: §7 Turns and multiplayer ("Conflict rules for simultaneous turns", `mp.simultaneous-until-contact`)
Requirements: LP-10
Tests: AT-MP-05

## Goal
No battles by race and no click races: deterministic first-arrival rules and an optional switch to sequential once wizards meet.

## Scope
- Paths stop before a tile that became enemy-occupied after planning (`move.interrupted`); first arrival holds the tile.
- Undo is not part of v1; document the hook point only.
- `mp.simultaneous-until-contact`: simultaneous until two wizards' movement ranges overlap, then sequential for that pair.

## Acceptance criteria
- [ ] AT-MP-05: two stacks planning paths to the same empty tile ⇒ first arrival occupies it, the other stops before it, no battle.
- [ ] Until-contact scenario: once ranges overlap, the pair alternates; other pairs stay simultaneous.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
