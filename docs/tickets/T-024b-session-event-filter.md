# T-024b: mom-session: event filter per seat view
Status: ready
Epic: Core foundations
Depends on: T-024a
Architecture: §7 Turns and multiplayer ("Network model"), §1 Layering (`view`)
Requirements: WLD-04, NFR-01
Tests: groundwork for AT-MP-03

## Goal
Each seat learns of only the events its scope may see (ADR-0320, ADR-0370). Split from T-024a, which filters patches.

## Scope
- `filter_events(state, scope, events) -> Vec<Event>` in `mom-session::filter`, keeping events in their order.
- By `Visibility`: `All` always; `Owner(wizard)` for the seat that owns the wizard (looked up through `wizards[wizard].seat` in the state after the command); `Tile { plane, x, y }` for a seat that currently sees the tile (its Visible fog). The observer scope `ViewScope::All` keeps every event.

## Out of scope
- Patch filter (T-024a). Network transport (T-039).

## Acceptance criteria
- [ ] Events are kept only where the scope may see them: a test with one event of each visibility, for a seat, the other seat and the observer.
- [ ] Golden hashes unchanged.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Owner visibility resolves the owner through the wizard's seat, since units and cities have no owner until T-031 (ADR-0320).
