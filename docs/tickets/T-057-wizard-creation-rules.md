# T-057: Wizard creation: picks, books, retorts, starting skill, race availability
Status: ready
Epic: World and setup
Depends on: T-056
Architecture: §5 Rules engine, §18 Requirement coverage (SET rows)
Requirements: SET-06, SET-07, SET-08, SET-09, SET-12, SET-13, SET-16
Tests: AT-SET-07, AT-SET-08 (name length), AT-SET-09, AT-SET-10, AT-SET-13, AT-SET-14, AT-SET-15 (mechanic forms)

## Goal
Custom wizards are validated against data: a pick budget, realm books, retorts with prerequisites, and race availability.

## Scope
- Content kinds `realm`, `retort` (picks, requirements as `Cond`, effects), `wizardPreset` (optional).
- `WizardSpec` validation: pick budget from data, books per realm, exclusive realm pairs, retort count limit, retort prerequisites, name length; custom wizards gated by difficulty.
- Starting casting skill as a stat (per-book base + retort modifiers).
- Race records with an availability condition (for example "requires retort X").
- Test content: five test realms with one exclusive pair, a few test retorts.

## Out of scope
- Starting spell picks (T-080); setup screens (T-105).

## Acceptance criteria
- [ ] Scenarios for AT-SET-07, -09, -10, -13, -14, -15 in mechanic form (pick count, exclusive pair refused, retort greyed until its book count, skill 12 vs 22 with a +10 retort at 6 books, races gated by a retort).
- [ ] AT-SET-08 mechanic: names longer than the data limit are refused.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Premade wizards are base content (blocked, T-125).
