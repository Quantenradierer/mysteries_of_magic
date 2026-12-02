# T-087: Banishment, return, elimination and the ultimate spell
Status: ready
Epic: Magic
Depends on: T-072, T-083
Architecture: §7 Turns and multiplayer (victory checks as hooks), §8 AI architecture ("What is rules, not AI")
Requirements: DIP-07, DIP-08, DIP-09, DIP-10, MAG-13, MAG-18, MAG-19, CTY-19, WIN-02
Tests: AT-CTY-16, AT-MAG-13, AT-MAG-16, AT-MAG-17, AT-DIP-10, AT-DIP-11 (mechanic forms)

## Goal
Losing the fortress city banishes a wizard; a return spell restores it; an ultimate spell banishes everyone else and wins.

## Scope
- Fortress flag on one city; capture ⇒ fortress destroyed, wizard banished: no power income, no overland casting except spells tagged `return`, combat casting at the banished multiplier.
- Return spell moves the fortress to a chosen own city.
- Elimination when the last city falls (or fortress falls with no other city); summons vanish.
- Conqueror loot: share of mana and gold, up to N random spells, fame (data).
- Ultimate spell: tagged spell enters every wizard's research list; casting start notifies all and applies a per-turn relation penalty; completion banishes all others permanently and fires `victory.magic`.

## Acceptance criteria
- [ ] AT-CTY-16 and AT-DIP-10: capturing a rival's fortress city banishes it; when its last city falls it is eliminated and its summons vanish.
- [ ] AT-MAG-13: a banished wizard can cast only the return spell.
- [ ] AT-DIP-11: rival with 400 mana, 300 gold ⇒ conqueror +200 mana, +150 gold, ≤ 2 spells, +5 fame.
- [ ] AT-MAG-16 mechanic: starting the ultimate spell notifies all and lowers each rival's relation by the data amount per turn, with no automatic war.
- [ ] AT-MAG-17: one turn from completion ⇒ rivals banished and victory event.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
