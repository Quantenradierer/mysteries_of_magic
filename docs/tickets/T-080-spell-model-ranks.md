# T-080: Spell model, learnable pools and starting spells
Status: ready
Epic: Magic
Depends on: T-057
Architecture: §5 Rules engine ("Content as data")
Requirements: MAG-01 (mechanic), MAG-02, MAG-03, SET-10, SET-11
Tests: AT-MAG-02, AT-SET-11, AT-SET-12 (mechanic forms)

## Goal
Spells are content with realm, rarity and category, and book counts decide which spells a wizard can ever learn.

## Scope
- `spell` content kind: realm, rarity, category, research cost, overland/combat cost, upkeep, targets, effects.
- `spellRanks` table in data: books per realm → learnable count per rarity; seeded draw of each wizard's learnable pool at setup.
- Starting spell picks: n − 1 commons for n ≥ 2 books, extra picks at the top book count (all from data); setup decision or `WizardSpec` field.
- Test content: a few spells per test realm and rarity.

## Acceptance criteria
- [ ] AT-MAG-02 mechanic: the configured book count yields the configured counts per rarity.
- [ ] AT-SET-11 mechanic: 1 book ⇒ its table row; the top row ⇒ all spells of the realm.
- [ ] AT-SET-12: 4 books ⇒ 3 common picks, no others.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
