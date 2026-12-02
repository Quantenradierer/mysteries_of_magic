# T-071: Power, mana, casting skill, research points and alchemy
Status: ready
Epic: Economy and cities
Depends on: T-034, T-057
Architecture: §7 Turns and multiplayer (power, research phases)
Requirements: ECO-07, ECO-08, ECO-09, ECO-10, ECO-11, ECO-12
Tests: AT-ECO-07, AT-ECO-08, AT-ECO-09, AT-ECO-10, AT-ECO-11, AT-ECO-12

## Goal
Magic power flows from sources into mana, research and casting skill, split by three linked shares.

## Scope
- Stat `wizard.power` (fortress per book, plane bonus, nodes, buildings, race traits).
- `MagicSetSplit { mana, research, skill }` per mille with locks; default split from data; linked adjustment rule.
- `power` phase: mana reserve, skill improvement points (skill N at N × (N − 1) + 1 points), research points (share + buildings + hero bonuses).
- `AlchemyConvert { from, amount }` at a ratio from data, modified by a retort.

## Acceptance criteria
- [ ] AT-ECO-07: 5 books + a power building ⇒ 5 + 1 + nodes.
- [ ] AT-ECO-08: locking research and moving mana changes skill only.
- [ ] AT-ECO-09: 50 power to mana ⇒ reserve +50 minus upkeep.
- [ ] AT-ECO-10: skill 11 at 111 points, still 11 at 132, 12 at 133.
- [ ] AT-ECO-11 mechanic: a research building and a hero research bonus add their values.
- [ ] AT-ECO-12: 100 gold ⇒ 50 mana, 100 with the retort.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
