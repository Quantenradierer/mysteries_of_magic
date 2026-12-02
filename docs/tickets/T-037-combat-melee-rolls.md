# T-037: mom-combat: melee with seeded to-hit and to-block rolls
Status: ready
Epic: Vertical slice
Depends on: T-036
Architecture: §10 Tactical combat ("Hit and block rolls")
Requirements: CMB-07, CMB-22, CMB-08 (simultaneous counter-attack)
Tests: AT-CMB-07

## Goal
Figure-by-figure melee resolved with 1d10 rolls on the battle's stream, with stats for every chance.

## Scope
- Stats `combat.toHit`, `combat.toBlock` (base 30% from data, floor 10%); each attack point rolls a hit on 1d10 ≥ 8 − bonus (or 10), each defence point a block likewise.
- Damage to the front figure, overflow to the next; figures die at zero hits; simultaneous counter-attack by the defender.
- Rule function `combat.rollStrike` registered by name.
- `BattleAct::Melee { who, target }` with adjacency check.

## Out of scope
- First strike and special attacks (T-090), ranged (T-089).

## Acceptance criteria
- [ ] AT-CMB-07: 6 figures of 3 attack vs 2 defence over 10,000 seeded rounds ⇒ hit rate and block rate 30% ± 1% (statistical scenario).
- [ ] Same battle log ⇒ same hashes natively and in WASM.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
