# ADR-0400: Seat event filter: owner lookup and what each scope may see

Status: proposed (provisional, written by T-024b)

## Context

ADR-0070 gives each event a `Visibility` (`All`, `Owner(wizard)`, `Tile`), and ADR-0320 fixes what a seat's view holds. T-024b must send each seat only the events it may see. The docs do not say: which wizard an owner event refers to when that wizard no longer exists in the state, whether a tile event uses the seat's current sight or its memory, or what the observer receives. T-039 puts these events on the wire, so the rule matters now.

## Decision

1. **Scopes.** `ViewScope::All` keeps every event. `ViewScope::Seat(seat)` keeps an event by its `Visibility`:
   - `All`: always.
   - `Owner(wizard)`: when `wizards[wizard].seat == seat`, read from the state after the command (ADR-0320 rule 4 applies: no owner of units or cities yet).
   - `Tile { plane, x, y }`: when the seat's Visible fog is set on that tile now. Remembered or explored-only tiles do not count.
2. **Unknown wizard.** An `Owner(wizard)` event whose wizard is not in the state is seen by no seat, only by the observer.
3. **Order.** `filter_events` keeps the surviving events in the order given. It changes no event, and the event's `seq` is the only identifier it relies on.
4. **State after the command.** The filter reads the state after the command, as the patch filter does (ADR-0370 rule 5).

## Consequences

- No change to state, the log or the golden hashes. The filter is pure over state and events.
- The owner should confirm: (a) that an owner event for a missing wizard is observer-only (the alternative is to send it to all seats); (b) that a tile event is not sent on remembered terrain (the ADR-0320 rule for sites).
