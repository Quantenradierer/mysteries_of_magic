# ADR-0521: excluded.toml layout and the ticket that owns a pending AT

Status: proposed (provisional, written by T-027)

## Context

T-027 requires every AT in `docs/spec/09-acceptance-tests.md` to have a scenario or an entry in
`crates/mom-scenarios/excluded.toml`, and a reason for every exclusion. Most ATs have no scenario
yet (194 of 196 at seeding). A table of one block per AT would be about 390 lines of data. Several
ATs are named by more than one ticket, and some only by done tickets.

## Decision

- `[excluded]` maps an AT ID to a non-blank reason. Only the coverage note's blocked items go here
  (AT-SET-08 at seeding).
- `[pending]` maps a ticket ID to the AT IDs it will turn into scenarios, grouped per ticket.
- An AT's pending ticket is the lowest-numbered named ticket that is not `done`. If every naming
  ticket is done, it is the last one named. Blocked tickets count as not done.
- The check accepts an AT that is listed under `[pending]`. It does not yet fail when a pending
  ticket is done and its entry remains: the ticket that lands a scenario removes the entry.

## Consequences

- The seed file is about 80 lines. Review of a pending entry is a review of one ticket's list.
- The owner may want the check to fail on stale pending entries once their ticket is done. That
  needs ticket status in the check, which is not built; left open here.
