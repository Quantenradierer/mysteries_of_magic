# T-106: Main screen: top bar, minimap, planes, unit panel, hotkeys
Status: ready
Epic: User interface
Depends on: T-061, T-068, T-009a
Architecture: §11 Presentation ("Accessibility and touch")
Requirements: UI-01, UI-02, UI-04, UI-05 (main screen), UI-07, WLD-05, NFR-06, NFR-08 (debug shortcuts)
Tests: AT-UI-01, AT-UI-02, AT-UI-06

## Goal
The full main screen with every top-bar entry, a minimap, plane switching and context buttons, all keyboard-reachable.

## Scope
- Top bar: Game, Spells, Armies, Cities, Magic, Info, Plane (screens open as they land; placeholders until then).
- Minimap of explored territory; plane toggle; gold, mana, food totals and per-turn change.
- Unit panel: Done (D), Wait (W), Patrol and one context button (Build, Purify, Meld) from unit grants.
- Rebindable keymap with defaults (map scroll, next turn, unit keys); debug shortcuts send `Debug` commands only in debug games.

## Acceptance criteria
- [ ] AT-UI-01, AT-UI-02 (Playwright; each button opens its screen or placeholder).
- [ ] AT-UI-06: settlers show Build [B]; a melding unit on a cleared node shows Meld.
- [ ] Rebinding a key persists and works.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
