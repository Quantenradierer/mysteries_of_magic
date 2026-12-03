# T-024a: mom-session: filtered patches per seat view
Status: done
Epic: Core foundations
Depends on: T-024
Architecture: §7 Turns and multiplayer ("Network model"), §1 Layering (`view`)
Requirements: WLD-04, NFR-01
Tests: groundwork for AT-MP-03

## Goal
Keep each seat's view current after every command: the filtered patch that takes the previous view to the new one (ADR-0320, ADR-0370). The event filter is split out as T-024b.

## Scope
- `ViewPatch` (per-entity `Put`/`Remove` and per-tile terrain ops) and `filter(prev, state, scope, patch)`, which only looks at entities the patch names and at tiles whose fog or terrain it touched; a fog change of the seat's own view re-checks every positional entity (units, cities, sites) so entities entering or leaving sight are created or removed.
- `apply(view, patch)` to advance a `SeatView` in place.

## Out of scope
- Event filter by `Visibility` (T-024b).
- Network transport (T-039).

## Acceptance criteria
- [x] Property test: applying the filtered patches to the previous seat view equals the fresh projection after every command, for each seat and for the observer scope.
- [x] No field of an entity outside vision appears in any filtered message for that seat (test serialises the messages and searches for the entity row).
- [x] Golden hashes unchanged (no core state or log change; the filter reads state and writes only views).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Tests cannot stamp vision through `Tx` (it is crate-private); drive fog with `PatchOp::Fog` and `Patch::apply`, as the core's own undo path does. Ownership of units and cities is not in the state until T-031, so no "own entity" exception exists yet (ADR-0320). `filter` takes the state after the command and the view from before it.
