# T-082: Casting cost: reductions and combat distance multiplier
Status: ready
Epic: Magic
Depends on: T-080
Architecture: §5 Rules engine (worked examples 1 and 2)
Requirements: MAG-11, MAG-12
Tests: AT-MAG-07 (cost part), AT-MAG-11, AT-MAG-12 (mechanic forms)

## Goal
`spell.castCost` and `spell.combatDistanceMult` as stats whose traces show every reduction and multiplier.

## Scope
- Cost reductions by book count, realm mastery-type retorts and others as one `pct` group; optional cap on the total reduction from data.
- Distance multiplier from a data table by distance to the fortress (and other plane); a retort `cap` modifier.
- World-scoped effects that change other wizards' costs (scope `allWizards` / `otherWizards`).

## Acceptance criteria
- [ ] AT-MAG-11 mechanic: battle 8 tiles from the fortress, base 10 ⇒ 15; with the capping retort 10; explain shows base → ×3/2 → cap.
- [ ] AT-MAG-12 mechanic: 8 books in a realm ⇒ 10% cheaper.
- [ ] AT-MAG-07 cost part: two reductions add in one group.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
