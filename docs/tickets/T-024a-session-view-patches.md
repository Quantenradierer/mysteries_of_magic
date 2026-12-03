# T-024a: mom-session: filtered patches and events per seat view
Status: ready
Epic: Core foundations
Depends on: T-024
Architecture: §7 Turns and multiplayer ("Network model"), §1 Layering (`view`)
Requirements: WLD-04, NFR-01
Tests: groundwork for AT-MP-03

## Goal
Keep each seat's view current after every command: the filtered patch that takes the previous view to the new one, and the events the seat may learn of (ADR-0320).

## Scope
- `ViewPatch` (per-entity `Put`/`Remove` and per-tile terrain ops) and `filter(prev, state, scope, patch)`, which only looks at entities the patch names and at tiles whose fog or terrain it touched; a fog change of the seat re-checks every positional entity (units, cities, sites) so entities entering or leaving sight are created or removed.
- `apply(view, patch)` to advance a `SeatView` in place.
- Event filter by `Visibility` (`All`, `Owner` through the wizard's seat, `Tile` through the seat's current sight).

## Out of scope
- Network transport (T-039).

## Acceptance criteria
- [ ] Property test: applying the filtered patches to the previous seat view equals the fresh projection after every command, for each seat and for the observer scope.
- [ ] No field of an entity outside vision appears in any filtered message for that seat (test serialises the messages and searches for the entity row).
- [ ] Events are kept only where the scope may see them.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Tests cannot stamp vision through `Tx` (it is crate-private); drive fog with `PatchOp::Fog` and `Patch::apply`, as the core's own undo path does. Ownership of units and cities is not in the state until T-031, so no "own entity" exception exists yet (ADR-0320).
