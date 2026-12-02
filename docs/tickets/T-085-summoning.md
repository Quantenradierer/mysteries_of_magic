# T-085: Summoned units and the summoning circle
Status: ready
Epic: Magic
Depends on: T-084, T-074
Architecture: §5 Rules engine (`spawnUnit` action)
Requirements: UNT-10, UNT-11, HER-02 (summon hero), DIP-11
Tests: AT-UNT-10, AT-UNT-11, AT-HER-03 (mechanic forms)

## Goal
Summoning spells create units at a relocatable summoning point; summons cost mana upkeep and gain no experience.

## Scope
- Summoning circle location per wizard (fortress by default); a relocation effect; `spawnUnit` there.
- Summoned tag: mana upkeep only (no gold or food), no normal XP.
- Summon-hero effect drawing from a hero pool (T-076) at no cost.

## Acceptance criteria
- [ ] AT-UNT-10 mechanic: after relocating the circle to city B, a summon appears in B.
- [ ] AT-UNT-11 mechanic: the summon costs its mana upkeep, no gold or food, and gains no XP from turns or battles.
- [ ] AT-HER-03 mechanic: the summon-hero spell adds a random hero from the configured pool at no cost.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
