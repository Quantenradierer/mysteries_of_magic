# T-092: Battle end rules: turn limit, flee, undead, fame, losses
Status: ready
Epic: Tactical and strategic combat
Depends on: T-091
Architecture: §10 Tactical combat (`combat.retreat`, `combat.end`)
Requirements: CMB-03, CMB-04, CMB-18, CMB-19, CMB-27, CMB-28, ECO-14
Tests: AT-CMB-03, AT-CMB-04, AT-CMB-17, AT-CMB-20 (mechanic forms)

## Goal
Every way a battle ends, and its overland consequences, follow data rules.

## Scope
- Turn limit from data (50) ⇒ defender wins.
- `BattleAct::Flee` and rule function `combat.retreat`: survival chances per unit kind and difficulty/rule profile; disabled-by-effect units lost; attackers return, defenders scatter; sea losses.
- Raising undead from dead enemies by an active effect at `combat.end`.
- Battle fame rules (kills threshold, expensive kill, hero losses) and fame floor.

## Acceptance criteria
- [ ] AT-CMB-03: two immobile sides, 51 turns ⇒ battle ends, defender wins.
- [ ] AT-CMB-04: 9 normal units flee 100 seeded times ⇒ about 50% lost on Normal; none on the protected difficulty.
- [ ] AT-CMB-17 mechanic: with the raise-undead effect active, dead enemy normal units return as the configured undead unit.
- [ ] AT-CMB-20 mechanic: 4 kills including an expensive unit and a lost level-3 hero ⇒ fame +1 +1 − 2.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
