# T-076: Heroes: levels, abilities, pools, prisoners, death
Status: ready
Epic: Units, heroes and items
Depends on: T-074
Architecture: §2 Game state model (heroes = units with a hero component)
Requirements: HER-02, HER-03 (mechanic), HER-04, HER-05, HER-06, HER-11, WLD-38
Tests: AT-HER-05, AT-HER-06, AT-HER-07 (death part), AT-WLD-23

## Goal
Heroes are units with a hero component: their own levels, fixed and random abilities, pools by condition, and permanent death.

## Scope
- `hero` content kind: cost, fame requirement, fixed abilities, random ability count and table, class (for item slots), eligibility conditions.
- Hero levels and level-up event (dialog in UI later); per-wizard hero limit from data.
- Hero pools for summoning and prisoners (subsets by data tag) with fallback rule.
- Prisoner hero reward from sites: joins only if the stack and hero limits allow.
- Death: the hero is gone; items dropped to the battle winner (with T-078); destroyed by effects tagged `destroys-items`.

## Acceptance criteria
- [ ] AT-HER-05 mechanic: hiring a test hero gives its fixed abilities plus one random ability.
- [ ] AT-HER-06: 199 XP ⇒ next level at 200 and a level-up event.
- [ ] AT-WLD-23: stack of 9 or hero limit reached ⇒ no prisoner joins.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
