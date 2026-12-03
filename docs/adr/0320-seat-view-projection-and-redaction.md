# ADR-0320: Seat view projection: what a seat may see, and how hidden fields are redacted

Status: proposed (provisional, written by T-024)

## Context

Architecture §7 says the host sends each seat "only what it may see" and §1 names a `view` layer, and WLD-04, AT-MP-03 and NFR-01 require fog and hidden reserves. The docs do not say: which tables a seat's view holds, how a hidden field is represented, who "owns" a unit or city (the state has no owner field until T-031), which plane a unit is on (no plane field yet), or what an observer sees. T-024 needs a projection now, and the patch filter (T-024a) depends on its shape.

## Decision

1. **Scopes.** `ViewScope::Seat(seat)` is one player's view. `ViewScope::All` is the observer's view (the "all" filter of §7), which is also what tests use. Teams and "follow wizard X" are not modelled yet.
2. **Projected tables.** Wizards (public; the row stays the same type), decisions (only the seat that answers them, `Decision::seat`), cities, units and sites (only on tiles the seat currently sees). Meta, RNG streams, seats, items, enchantments, conditions and battles are not projected until each has a visibility rule. Seats and RNG streams in particular must not leak.
3. **Redaction keeps the type.** A hidden field is replaced by its zero value rather than removed. Wizard gold is zero in other seats' views. Wizard options are public (their `OptionSet` events are `All`, ADR-0150), so they are not redacted.
4. **No owner exception yet.** Units and cities have no owner until T-031, so the rule "own entities fully" has no effect yet: they are visible on sight alone. When owners exist, `project_entity` gets an owner branch and this ADR is amended.
5. **Plane.** Units and cities are placed on plane 0. Sites carry their plane.
6. **Terrain.** A seat's view holds terrain for each explored tile: the current value while visible, the remembered value otherwise (`MapState::seen_terrain`). Unexplored tiles have no entry. Fog bits are not in the view; the renderer's fog comes later.
7. **Key order.** `TableKey` derives `Ord` so views can key entities by table. This changes no bytes and no hash.

## Consequences

- No change to state, the log or the golden hashes.
- The host's `HostMsg` is still unfiltered. T-024a adds the patch and event filters; T-039 applies them on the wire.
- The owner should confirm: (a) whether an owned unit or city out of sight should still show its full row to its owner (the default here: yes, once owners exist); (b) whether wizards' options and rule profile are public; (c) whether sites on remembered tiles should stay visible (here: no, they vanish with sight). Rule 4 changes when T-031 lands.
