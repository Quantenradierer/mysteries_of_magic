# ADR-0370: Seat view patches: shape, change detection and fog triggers

Status: proposed (provisional, written by T-024a)

## Context

ADR-0320 fixed what a seat's view holds. T-024a must keep that view current after each command without resending the world. The docs do not say: what a view patch contains, how a filter finds what changed, which fog changes force a re-check, or what the filter reads. T-039 puts these patches on the wire, so the shape matters now.

## Decision

1. **Shape.** A `ViewPatch` is a list of `ViewOp`: `Put { table, key, row }` (a row the scope sees now, as postcard bytes), `Remove { table, key }` (a row it no longer sees), and `Tile { index, value }` (the terrain the seat knows of a tile; `None` forgets it).
2. **Only changes are sent.** A `Put` is emitted only when the new row differs from the view's row; a `Remove` only when the view held the row; a `Tile` only when the value differs.
3. **Named entities only.** `filter` looks at the entities a core patch names (`Create`, `Set`, `Delete`) and at the terrain tiles and fog cells it touches. Projection of an entity depends only on its own row and the scope's fog, so nothing else can change.
4. **Fog re-check.** A `Fog` op on the scope's own seat (never another seat's, never for `ViewScope::All`) re-checks every positional entity (units, cities, sites) and the touched tile. Visibility bits are the only fog that moves rows; explored and remembered changes re-check the tile's terrain only.
5. **Inputs.** `filter(prev, state, scope, patch)` takes the view before the command and the state after it, so `filter` and `project` agree on the same state.

## Consequences

- No change to state, the log or the golden hashes. The filter is pure over the view and state.
- Cost is proportional to the named entities, plus all positional rows when the seat's sight changes. This is the simple, correct baseline; a per-tile index can replace the full re-check later without changing the shape.
- The owner should confirm: (a) the `Put` and `Remove` shape, which T-039 sends on the wire; (b) that a seat's sight change re-checks all positional rows rather than only the touched tiles.
