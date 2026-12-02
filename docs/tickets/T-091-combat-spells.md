# T-091: Combat spells, casters and node fizzle
Status: ready
Epic: Tactical and strategic combat
Depends on: T-090, T-082, T-062, T-077
Architecture: §10 Tactical combat ("Node battles"), §5 Rules engine (hooks)
Requirements: CMB-13, CMB-15, CMB-16, CMB-17, HER-07, ITM-06, WLD-14
Tests: AT-CMB-14, AT-CMB-15, AT-CMB-16, AT-ITM-06 (mechanic forms)

## Goal
Wizards, caster heroes and items cast combat spells once per caster per turn, paying distance-scaled costs.

## Scope
- `BattleAct::Cast`; `cast_this_turn` per caster; wizard pays `spell.castCost` with distance; hero casters from their own mana pool; item charges per battle.
- Effect families with test spells: direct damage, buff/debuff, battlefield enchantment, combat summon (battle-only combatant), dispel; overland enchantments that apply in battle (CMB-17).
- Node square fizzle on `combat.spellCast`: dispel-style roll at the node's strength, cost charged per data; immunity by retort.

## Acceptance criteria
- [ ] AT-CMB-15: a second wizard cast in one turn is refused; a caster hero may still cast once.
- [ ] AT-CMB-16 mechanic: one test spell per family applies its effect.
- [ ] AT-CMB-14 mechanic: on a node's own square, a 50-cost spell fizzles about 50% over 1,000 casts; never with the immunity retort.
- [ ] AT-ITM-06 mechanic: an item with 2 charges allows 2 casts per battle and no wizard mana.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
