# T-056: Game setup options: difficulty, opponents, land, magic, map size, banners
Status: ready
Epic: World and setup
Depends on: T-030a
Architecture: §18 Requirement coverage (SET rows), §9 Map
Requirements: SET-02, SET-03, SET-04, SET-05, SET-14, NFR-01, LP-15, LP-21 (size)
Tests: AT-SET-03, AT-SET-04, AT-SET-16, AT-NFR-01 (engine part)

## Goal
All new-game options are setup data with effects defined in content.

## Scope
- `difficulty` content kind (index, starting gold, later AI modifiers), opponent count, land size and magic strength as setup params read by rules; map width/height up to 240 × 160 (default from data), 2–14 wizards.
- Banner colours: setup data with a colour-blind-safe palette of at least 14; AI wizards take the colours left after humans pick.
- Validation rejects impossible setups with typed reasons.

## Acceptance criteria
- [ ] AT-SET-03 mechanic: starting gold per difficulty comes from the `difficulty` records.
- [ ] AT-SET-04: 1 and 4 opponents ⇒ that many AI wizards (also 13 for the v1 maximum).
- [ ] AT-SET-16: banners unique; AIs use the remaining colours.
- [ ] Setup accepts 240 × 160 and refuses 241 × 160.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
