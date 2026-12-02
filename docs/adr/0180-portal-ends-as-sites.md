# ADR-0180: portal ends are sites marked by `portal_to`; same-tile portals allowed

Status: proposed (provisional, written by T-011b)

## Context

WLD-19 and architecture §9 say a link between planes is map data: a portal end is a site entity that leads from `(plane, x, y)` to another tile. T-011b stores each end as a `Site` row. The docs do not say how an end is told apart from a plain site, whether a portal may join a tile to itself, or whether `portals_at` reports ordinary sites. Site kinds (encounter sites, T-059) do not exist yet.

## Decision

1. **A portal end is a `Site` whose `portal_to` is `Some(tile)`.** There is no kind field yet. `Site` gains `plane` and `portal_to` after `x` and `y`, so the existing field numbers are unchanged.
2. **Both ends are created by `Tx::create_portal(a, b)`**, which checks both tiles against the map before writing anything. A tile off the map is `Reject::OutOfBounds`.
3. **A portal from a tile to itself is allowed.** It is harmless, and refusing it later is a one-line check, while removing a refusal would mean accepting stored data already made.
4. **`portals_at` returns only portal ends**, in ID order, by scanning the site table. It is O(sites); an index is a later change if profiling asks for it.

## Consequences

- Golden hashes do not change: sites are empty in the golden replay.
- When site kinds arrive (T-059), a kind field should be added after `portal_to`. A portal end would then be a site of kind "portal".
- The owner should confirm the same-tile rule and the "portal ends only" result of `portals_at`.
