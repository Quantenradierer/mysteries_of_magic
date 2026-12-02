# T-073: Unit model, abilities as reusable rules, weapon quality, capacities
Status: ready
Epic: Units, heroes and items
Depends on: T-037, T-016
Architecture: §5 Rules engine (grants), §2 Game state model (capacities)
Requirements: UNT-01, UNT-03, UNT-06, NFR-02, SYS-06 (table limits)
Tests: AT-UNT-03, AT-UNT-06, AT-UNT-01 (mechanic form)

## Goal
The full unit record from data, abilities as tags and modifiers usable by any source, and weapon grades.

## Scope
- Unit content: figures, melee, ranged kind and ammo, defence, resistance, hits, moves, movement profiles, cost, upkeep, abilities (grants), realm/kind tags (normal, summoned, undead).
- Ability registry: each ability is effects in data plus, where needed, a named rule hook; the same ability on a unit, an item or an enchantment takes the same path.
- Weapon grade from the producing city's buildings/specials as modifiers.
- Capacities from data: unit and city table limits, refusal thresholds by rule profile.

## Acceptance criteria
- [ ] AT-UNT-06 mechanic: a test "first strike"-style ability on a unit, an item and an enchantment ⇒ same rule path, same outcome.
- [ ] AT-UNT-03 mechanic: a unit built in a city with the weapon-grade building and special shows the bonus.
- [ ] AT-UNT-01 mechanic: every loaded unit's stats equal its data record (generic check over any content pack).
- [ ] Unit creation refused above the capacity threshold.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
