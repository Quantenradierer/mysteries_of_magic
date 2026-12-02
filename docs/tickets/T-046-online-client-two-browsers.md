# T-046: Online client and two-browser end-to-end test
Status: ready
Epic: Vertical slice
Depends on: T-045, T-040
Architecture: §1 Layering ("Online play"), §7 Turns and multiplayer
Requirements: NFR-01, LP-09 (live online)
Tests: Playwright two-context test

## Goal
Two browsers play one online game against a local `mom-server` through a battle.

## Scope
- WebSocket transport in `client-sdk` behind the same `CoreClient` interface; the local Worker runs the core in view mode for previews.
- Minimal "create / join game" form (server URL, seat token).
- Playwright test starting `mom-server` and two browser contexts: both move, one attacks the other, the battle ends.

## Out of scope
- Lobby, reconnect (T-052, T-053).

## Acceptance criteria
- [ ] The two-browser test passes in CI (Chromium is enough here).
- [ ] CI green: `pnpm check` and `cargo deny check` pass
