# T-024: mom-session: seat view projection (state, visibility, redaction)
Status: done
Epic: Core foundations
Depends on: T-022, T-011, T-011a
Architecture: §7 Turns and multiplayer ("Network model"), §1 Layering (`view`)
Requirements: WLD-04, NFR-01
Tests: groundwork for AT-MP-03

## Goal
Each seat's projected view holds only what it may see. Split from the original T-024: the patch filter, event filter and property test are in T-024a (ADR-0320).

## Scope
- `SeatView` projection: own wizard with its gold, other wizards without gold, decisions only for the seat that answers them, units/cities/sites only on tiles the seat sees now, remembered terrain elsewhere.
- Observer scope "all" (`ViewScope::All`), used by tests and later spectators.

## Out of scope
- Patch filter, event filter, the property test (T-024a).
- Network transport (T-039).

## Acceptance criteria
- [x] No field of an entity outside vision appears in a seat's projection (test serialises the projection and searches for the unit row and the rival's gold).
- [x] Observer scope sees every unit and every tile.
- [x] Golden hashes unchanged (no core state or log change; `TableKey` gained an `Ord` derive only).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
This is the foundation for AT-MP-03.
