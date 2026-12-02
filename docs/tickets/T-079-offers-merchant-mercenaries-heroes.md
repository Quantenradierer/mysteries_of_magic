# T-079: Offers phase: merchant, mercenaries, hero offers
Status: ready
Epic: Units, heroes and items
Depends on: T-078, T-072
Architecture: §7 Turns and multiplayer (offers phase), §3 Commands and events (decisions)
Requirements: ITM-07, UNT-12, UNT-13, UNT-14, HER-01, HER-08, HER-09, HER-10
Tests: AT-ECO-14, AT-UNT-12, AT-UNT-13, AT-HER-01, AT-HER-02, AT-HER-08, AT-HER-09

## Goal
Once per wizard per turn, roll merchant, mercenary and hero offers in data order, each as a decision with a price.

## Scope
- `offers` phase on the `offers` stream; chance formulas, caps and doubling retorts from data; rule-profile bonuses; no offers without a fortress.
- Merchant: random prefab item, price multiple of value, only if the wizard holds the full price.
- Mercenaries: earliest turn, level from d100 + fame bands, count roll, price formula, arrive at the fortress with that level's XP.
- Hero offers: free-slot check, eligibility by fame and conditions, fee formula, skip-and-level when unaffordable.

## Acceptance criteria
- [ ] AT-ECO-14: fame 50, 1,000 seeded turns ⇒ merchant offers on about 4% of turns, price 3 × value.
- [ ] AT-UNT-12: none on turn 29; possible on turn 31 at the lowest level, 1 unit.
- [ ] AT-UNT-13: 2 units of cost 40 at level 2 ⇒ 200; 100 with the halving retort.
- [ ] AT-HER-01: about 3% hero offers over 1,000 turns at fame 0; AT-HER-02: none at the hero limit.
- [ ] AT-HER-08 mechanic: heroes needing more fame or a missing book are excluded; AT-HER-09: unaffordable fee ⇒ skipped and the hero gains a level.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
