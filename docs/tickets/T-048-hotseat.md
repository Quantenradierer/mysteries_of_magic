# T-048: Hotseat: several local seats with handover
Status: ready
Epic: Multiplayer v1
Depends on: T-047
Architecture: §7 Turns and multiplayer ("Hotseat is the sequential scheduler…")
Requirements: NFR-01, LP-09 (hotseat)
Tests: AT-MP-01

## Goal
Several humans share one browser, each seeing only their own fog of war.

## Scope
- Several local seats in one client Worker under `classic.sequential`.
- Handover screen between seats that hides the map; the store swaps to the next seat's view (no data of the previous seat remains in UI state).
- Pending decisions of a seat are shown only to that seat; a per-seat "auto" setting answers with defaults.

## Out of scope
- Online simultaneous turns (T-049).

## Acceptance criteria
- [ ] AT-MP-01: 2 humans + 1 passive seat; after human 1 ends the turn the handover screen hides the map and human 2 sees only their own fog (Playwright).
- [ ] CI green: `pnpm check` and `cargo deny check` pass
