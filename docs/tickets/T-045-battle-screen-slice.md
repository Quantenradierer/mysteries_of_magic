# T-045: Battle screen for the slice
Status: ready
Epic: Vertical slice
Depends on: T-044, T-038
Architecture: §11 Presentation, §10 Tactical combat
Requirements: CMB-05, CMB-06 (subset)
Tests: Playwright flow test

## Goal
Fight a tactical battle in the browser and see the results.

## Scope
- Pixi battlefield view in `packages/renderer`; React combat panel with Move, Melee, Wait, Done; active-unit highlight.
- Results dialog from the results event (losses, XP, fame, loot).
- The event queue plays strike results at a configurable speed, skippable.

## Out of scope
- Spells, ranged, flee, Auto (T-113).

## Acceptance criteria
- [ ] Playwright: attack an enemy stack, win with scripted moves, see the results dialog.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
