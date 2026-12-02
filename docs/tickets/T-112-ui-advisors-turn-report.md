# T-112: Advisors and turn report
Status: ready
Epic: User interface
Depends on: T-107, T-104, T-097
Architecture: §11 Presentation
Requirements: UI-08, TRN-03, WIN-07, WLD-05
Tests: AT-UI-07, AT-TRN-03

## Goal
Nine information views reachable from the Info menu and F1–F9, and a turn-start report.

## Scope
- Info menu in a fixed order with F1–F9: tile inspector (terrain, specials, can found a city, max size), world map per plane, known spells, power history chart, strength comparison, turn report repeat, income breakdown (explain), auto-production toggle, wizard statistics.
- Turn report from the seat's events since its last turn (completed items, new spells, events, offers), with clickable entries.

## Acceptance criteria
- [ ] AT-UI-07: F1–F9 open the nine views in order (names are our own i18n keys).
- [ ] AT-TRN-03: a building completed this turn is listed in the report.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The source spec names the original advisors; use our own names.
