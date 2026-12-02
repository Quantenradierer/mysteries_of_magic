# T-105: Main menu and new-game flow
Status: ready
Epic: User interface
Depends on: T-057, T-080, T-054, T-053
Architecture: §11 Presentation, §7 Turns and multiplayer
Requirements: SET-01, SET-02 – SET-16 (screens), NFR-01
Tests: AT-SET-01, AT-SET-02, AT-SET-07, AT-SET-08 (UI part), AT-NFR-01

## Goal
Players start, continue and load games, and create a wizard, from screens driven entirely by setup data.

## Scope
- Main menu: Continue, Load, New Game, Hall of Fame, Quit (hotkeys C, L, N, H, Q; Continue and Load hidden without saves).
- New-game flow: mode (single-player, hotseat, online), options (difficulty, opponents/wizard count 2–14, land, magic, map size up to 240 × 160, default from data), wizard (preset or custom: name, picks, books, retorts greyed by prerequisites), starting spells, race, banner.
- All lists come from content; no names in code.

## Acceptance criteria
- [ ] AT-SET-01 and AT-SET-02 (Playwright).
- [ ] AT-SET-07: custom unavailable on the lowest difficulty, available above.
- [ ] AT-SET-08 UI part: name input stops at the data limit.
- [ ] AT-NFR-01: New Game offers single-player, hotseat and online; 2–14 wizards; map size selectable up to 240 × 160 with the default preselected.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
