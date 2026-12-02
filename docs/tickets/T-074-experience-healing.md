# T-074: Experience levels and healing
Status: ready
Epic: Units, heroes and items
Depends on: T-073, T-023
Architecture: §7 Turns and multiplayer (xp, heal phases)
Requirements: UNT-04, UNT-05
Tests: AT-UNT-04, AT-UNT-05

## Goal
Units gain experience per turn and in battle, level up by thresholds, and heal by location.

## Scope
- XP thresholds and level modifiers from data; per-turn XP for units without the no-XP tag; normal XP cap; extra levels granted by effects beyond the cap.
- `xp` and `heal` phases; heal rate stat (field, city, city with a healing building, healer ability in the stack).

## Acceptance criteria
- [ ] AT-UNT-04: 119 XP ⇒ top normal level at 120; XP stops at the cap; two level-granting effects show the extra level.
- [ ] AT-UNT-05: half-damaged units heal 5% / 10% / 1/6 / +20% of max hits in the four situations (data values).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
