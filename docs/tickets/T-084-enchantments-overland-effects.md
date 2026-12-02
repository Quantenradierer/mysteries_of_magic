# T-084: Enchantment entities, upkeep and overland effect families
Status: ready
Epic: Magic
Depends on: T-083, T-066
Architecture: §2 Game state model ("Enchantments are entities"), §5 Rules engine
Requirements: MAG-14, ECO-13 (mana shortfall), WLD-08, WLD-15, SYS-07, CMB-17 (effects carried into battle)
Tests: AT-MAG-14, AT-SYS-05 (mechanic form)

## Goal
Persistent spells are entities on a target, paying mana upkeep, removable, and expressing their effects as modifiers and triggers.

## Scope
- Enchantment entities targeting world, wizard, city, unit, tile or site; upkeep in `wizard.upkeep.mana`; `EnchCancel`; removal on mana shortfall by the data rule.
- Effect families with test spells: city buff, city curse, unit buff, global modifier, terrain change (`changeTerrain`, with the cost-layer policy from T-012), node drain, turn-skip global (other wizards' phases skipped, per-turn cost, ends when mana runs out).
- Casting a global already active elsewhere is allowed or refused per data.

## Acceptance criteria
- [ ] AT-MAG-14: cancelling an own city enchantment stops its upkeep next turn.
- [ ] AT-SYS-05 mechanic: turn-skip global with cost 200 and 500 mana ⇒ 300, 100, then it ends; rivals do not act meanwhile; the turn counter still advances.
- [ ] Terrain change scenario updates movement costs per the configured policy.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
