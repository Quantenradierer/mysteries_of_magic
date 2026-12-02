# T-012b: mom-core: cost layers as state behind classic.terrain-change-keeps-move-cost
Status: ready
Epic: Core foundations
Depends on: T-012, T-009b
Architecture: §9 Map ("Pathfinding and vision", last paragraph)
Requirements: WLD-08 (1.31 bug kept behind a quirk)
Tests: new unit tests; golden hashes checked

## Goal
With the quirk on, the per-profile cost layers are game state: serialised, hashed, and rewritten only by map generation, road building and city removal, so a terrain change keeps the old movement cost.

## Scope
- A cost-layer store in `mom-core` state, written only through `Tx` (recorded patch ops, inverse).
- Read the quirk from the option registry (T-009b); with it off, layers stay derived (T-012).
- Refresh rules for road building and city removal (the writes the quirk allows).

## Out of scope
- Road movement costs (WLD-07) beyond what the layer already carries (T-031).

## Acceptance criteria
- [ ] With the quirk on, changing terrain through `Tx` leaves the cost layer unchanged; the layer is in the hash.
- [ ] With the quirk off, the layer follows terrain as in T-012.
- [ ] A rejected command or an inverse patch restores the hash.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Adding state changes canonical bytes; decide the quirk default and the storage form before building (propose an ADR in 0212 if it is not decided by the docs).
