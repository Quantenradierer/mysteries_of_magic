# T-032: City stats I: food, maximum size and growth with explain
Status: ready
Epic: Vertical slice
Depends on: T-030a, T-015, T-016
Architecture: §5 Rules engine ("Stats"), §11 Presentation ("Tooltips that show the maths")
Requirements: ECO-05, CTY-03 (basic), CTY-04
Tests: AT-ECO-05, AT-CTY-04 (mechanic form)

## Goal
City food and growth as stats with explain traces, all numbers from content.

## Scope
- Stats `city.food.produced`, `city.food.upkeep`, `city.food.net`, `city.maxSize`, `city.growth`; farmers and workers on the city; normal units cost food.
- Race growth modifier and building growth bonuses as modifiers in test content (`test:building/granary`).
- Explain traces for each.

## Out of scope
- Catchment exclusions and specials (T-067), starvation (T-066).

## Acceptance criteria
- [ ] AT-ECO-05: population 4, 2 farmers at 2 food, 2 normal units ⇒ net food −2.
- [ ] AT-CTY-04 mechanic: population 5, max 15, race growth +2, granary +2 ⇒ growth 90 per turn with the formula ((max − pop + 1) / 2 + bonuses) × 10 written in content.
- [ ] Each stat's explain lists every contributing source.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Source AT-CTY-04 names an original race; the test race carries the same modifier.
