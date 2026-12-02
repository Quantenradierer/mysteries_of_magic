# T-044: ui: main screen for the slice
Status: ready
Epic: Vertical slice
Depends on: T-043, T-034
Architecture: §11 Presentation
Requirements: UI-01 (subset), UNT-07 (subset), CTY-11
Tests: Playwright flow test

## Goal
A human can play the slice: select and move units, set city production, read numbers with their explanation, end the turn.

## Scope
- New package `packages/ui` (`CLAUDE.md`), React 19.
- Unit panel with Move, Go To, Wait, Done, Sentry; city panel with population, food, production, gold and a build picker; reserves and per-turn change; Next Turn.
- Explain popover on any city number (calls `CoreClient.explain`).
- `packages/client-web` hosts the app instead of the spike page (keep the golden test).

## Out of scope
- Full city screen (T-108), help windows (T-107).

## Acceptance criteria
- [ ] Playwright: start a local game, move a unit, set a build, end two turns, see the item progress.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
