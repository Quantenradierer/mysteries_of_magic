# ADR-0420: Provenance field optional; ocean move cost 0

Status: proposed (provisional, written by T-021)

## Context

Architecture §6 says every Classic record carries provenance `{ source, verified, note }`. T-021
asks for a `provenance` field on the test content. Existing content (tests in `mom-modhost`) has no
provenance, and the field is required neither by the architecture nor by any ticket.

T-021 also asks for an ocean terrain, but gives no move cost for it.

## Decision

1. `provenance` is an optional member of every content record (`Option<Provenance>`, with `source`
   and an optional `note`). Records without it still load. Content that claims a source (all of
   `data/test-content`) sets it. Making it required is a later change, once the Classic data mod
   exists.
2. `test:terrain/ocean` has `moveCost: 0`, which the README reads as "no land movement". No sea
   rule is defined yet.

Provisional: the owner may prefer a required provenance field, or a separate sea-movement field.

## Consequences

- The schema files under `data/schemas/1/` gained the `provenance` property (regenerated).
- Loader tests pin the counts, IDs and move costs of `data/test-content`.
