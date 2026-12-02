# T-115: Settings, Hall of Fame, accessibility and UI inventory check
Status: ready
Epic: User interface
Depends on: T-105, T-104, T-009b
Architecture: §12 Persistence ("Settings and Hall of Fame"), §11 Presentation ("Accessibility and touch")
Requirements: SYS-02, SYS-05, SYS-08, WIN-06, NFR-06, LP-08 (v1 part), UI-06 (reframed)
Tests: AT-SYS-03, AT-WIN-05, AT-UI-05 (reframed)

## Goal
Client settings and the Hall of Fame persist locally; the UI is accessible; a test proves our own screen inventory is complete.

## Scope
- Settings split: client toggles and new-game defaults in IndexedDB (defaults from a data file); rule-relevant options go through `SetOption`.
- Hall of Fame: top 10 (name, race, score %) written at game end, debug games excluded; reachable from the menu and after every game.
- UI scale, text size, colour-blind-safe banners, touch long-press = right-click, screen-reader list view of cities and units.
- `packages/ui/inventory.json`: our list of screens, controls, dialogs and hotkeys; a Playwright walk-through checks every row.

## Acceptance criteria
- [ ] AT-SYS-03 mechanic: with no stored settings, all toggles default per the defaults file and new-game defaults apply.
- [ ] AT-WIN-05: after 11 finished games the 10 best are listed.
- [ ] AT-UI-05 reframed: the inventory walk-through passes.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
