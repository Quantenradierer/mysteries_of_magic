# T-063: Encounter sites: guardians, confirmation, treasure
Status: ready
Epic: World and setup
Depends on: T-059, T-038
Architecture: §3 Commands and events (decisions), §5 Rules engine
Requirements: WLD-16, WLD-17, WLD-18, WLD-33, WLD-34, WLD-35, WLD-36
Tests: AT-WLD-11, AT-WLD-12, AT-WLD-19, AT-WLD-20, AT-WLD-21

## Goal
Sites hold guardians bought from a budget and a treasure; entering asks for confirmation and starts a battle.

## Scope
- Guardian budget per site kind from data formulas (plane, magic strength, difficulty); realm draw per site kind; main and secondary guardian groups bought from the realm's creature list within limits.
- Entering a site opens a confirmation decision naming the guardians (or "unknown"); yes ⇒ site battle.
- Treasure value from guardians, spent in weighted draws; this ticket pays gold and mana; other reward kinds are hooks filled by T-078 (items), T-081 (spells, books/retorts) and T-076 (prisoner heroes). No reward below the minimum value.

## Acceptance criteria
- [ ] AT-WLD-11: warning names guardians; No cancels, Yes starts combat.
- [ ] AT-WLD-12: rewards equal the stored record; nothing below the minimum.
- [ ] AT-WLD-19: budgets equal the formula × difficulty factor.
- [ ] AT-WLD-20 mechanic: a site kind with a 3:1 realm table gives about 3:1 over 50 sites.
- [ ] AT-WLD-21: budget 600 ⇒ ≤ 9 units, first group ≤ 8, costs within budget.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The 1.31 guardian-realm and treasure quirks (WLD-34, WLD-44) are not reproduced; see README epic notes.
