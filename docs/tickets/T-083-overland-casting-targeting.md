# T-083: Overland casting, skill limit and targeting
Status: ready
Epic: Magic
Depends on: T-082, T-071
Architecture: §7 Turns and multiplayer (spellCasting, turnStart phases), §3 Commands and events (decisions)
Requirements: MAG-08, MAG-09, MAG-10
Tests: AT-MAG-09, AT-MAG-10 (mechanic form)

## Goal
Overland spells consume mana up to the casting skill per turn and ask for a legal target when done.

## Scope
- `SpellCast` starts overland casting; `spellCasting` phase spends min(skill, remaining, mana); cancel keeps what was spent.
- On completion a targeting decision with legality checks per target kind (unit, city, tile, wizard, node, own/enemy); untargeted spells resolve immediately.
- Spellbook query: castable spells with cost and turns to cast.

## Acceptance criteria
- [ ] AT-MAG-09: skill 20, cost 50 ⇒ 3 turns; cancel refunds nothing further.
- [ ] AT-MAG-10 mechanic: an own-city-only spell refuses an enemy city and accepts an own city.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
