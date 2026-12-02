# T-054: Save slots, autosave and browser storage
Status: ready
Epic: Persistence
Depends on: T-047
Architecture: §12 Persistence ("Two save kinds", "Local storage")
Requirements: SYS-01, SYS-04
Tests: AT-SYS-01, AT-SYS-02

## Goal
Players save and load from named slots plus an automatic Continue save, stored privately in the browser.

## Scope
- Persistence Worker writing `.momr` files to OPFS via synchronous access handles; save index in IndexedDB; request persistent storage.
- 8 named slots + Continue; Continue written every 4th turn by an `autosave` host checkpoint phase and on a hotkey; slot count and interval from data.
- Export/import `.momr` files.
- Save/load dialog in the Game menu.

## Out of scope
- Cloud saves (later).

## Acceptance criteria
- [ ] AT-SYS-01: save to slot 3, reload the page, load slot 3 ⇒ identical hash; Continue loads the last autosave (Playwright).
- [ ] AT-SYS-02: starting on turn 3, the Continue save is written on turns 4 and 8 (scenario on the host).
- [ ] CI green: `pnpm check` and `cargo deny check` pass
