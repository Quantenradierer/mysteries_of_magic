# T-081: Research: choices, progress, completion, other sources
Status: ready
Epic: Magic
Depends on: T-080, T-071, T-063
Architecture: §7 Turns and multiplayer (research phase)
Requirements: MAG-04, MAG-05, MAG-06, MAG-07, ECO-11, WLD-37
Tests: AT-MAG-04, AT-MAG-05, AT-MAG-06, AT-MAG-07 (research part), AT-WLD-22 (mechanic form)

## Goal
Wizards pick spells to research from a drawn list and learn them when points accumulate.

## Scope
- Research choices: up to 8 drawn from the learnable pool, lowest rarity first; `ResearchPick`; completion adds the spell and opens a new pick decision.
- Stat `spell.researchCost` with book and retort reductions.
- Other sources add spells without research: site spell rewards and trades (hook for T-096).
- Book-or-retort site reward (WLD-37): a book of the site's realm or a missing retort by data weights, never an excluded realm pair; replaces the site's other rewards.

## Acceptance criteria
- [ ] AT-MAG-04: at most 8 choices, lowest rarity first.
- [ ] AT-MAG-05: completed research adds the spell and offers a new pick.
- [ ] AT-MAG-06: a site spell reward adds the spell without research.
- [ ] AT-WLD-22 mechanic: a book reward for a wizard with an exclusive realm never gives the excluded realm and gives no gold or items.
- [ ] AT-MAG-07 mechanic: research cost reduced by the book and retort rules in data (explain shows each).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
