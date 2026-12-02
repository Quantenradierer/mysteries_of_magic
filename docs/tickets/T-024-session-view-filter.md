# T-024: mom-session: seat view filter for state, patches and events
Status: ready
Epic: Core foundations
Depends on: T-022, T-011, T-011a
Architecture: §7 Turns and multiplayer ("Network model"), §1 Layering (`view`)
Requirements: WLD-04, NFR-01
Tests: groundwork for AT-MP-03

## Goal
Each seat receives only what it may see: a projected snapshot, filtered patches and filtered events.

## Scope
- `SeatView` projection: own entities fully, others only on currently visible tiles, remembered terrain elsewhere, hidden fields stripped (for example rival reserves).
- Patch filter: drop or rewrite ops on entities/tiles outside the seat's vision; emit create/delete when entities enter or leave vision.
- Event filter by `Visibility`.
- Observer seats with an "all" filter (used by tests and later spectators).

## Out of scope
- Network transport (T-039).

## Acceptance criteria
- [ ] Property test: applying the filtered patches to the previous seat view equals the fresh projection after every command.
- [ ] No field of an entity outside vision appears in any message for that seat (test that serialises messages and searches for the entity ID).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
This is the foundation for AT-MP-03.
