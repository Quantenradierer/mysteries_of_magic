# T-089: Ranged attacks, ammunition and action costs
Status: ready
Epic: Tactical and strategic combat
Depends on: T-088, T-073
Architecture: §10 Tactical combat ("Range penalty", action costs)
Requirements: CMB-06, CMB-09, CMB-23, CMB-24
Tests: AT-CMB-06, AT-CMB-09, AT-CMB-10

## Goal
Ranged attacks with ammo, distance penalties and mana-fuelled shots; every action has a movement cost.

## Scope
- `BattleAct::Ranged` with line rules; stat `combat.rangePenalty` (−10% per full 3 cells, capped by an ability; none for magic ranged).
- Ammo from unit data; magic ranged shots paid from the unit's own mana pool.
- Rule function `combat.actionCost`: melee costs half full movement rounded up; a hero cast uses all remaining; ranged cost from data (configurable).

## Acceptance criteria
- [ ] AT-CMB-06: a 2-MP unit's attack uses half its movement; a caster uses all.
- [ ] AT-CMB-09: at 2, 5, 6 cells over 10,000 shots ⇒ 30%, 20%, 10%; with the range ability 20% at 6.
- [ ] AT-CMB-10 mechanic: magic shooters get 4 shots; a mana-pool shooter with 10 mana and cost 3 gets 3 shots (9 mana).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
