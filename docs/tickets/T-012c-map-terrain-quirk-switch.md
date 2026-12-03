# T-012c: mom-core: terrain-change quirk switch and cost-layer refresh rules
Status: done
Epic: Core foundations
Depends on: T-012b, T-009b
Architecture: §9 Map ("Pathfinding and vision", last paragraph)
Requirements: WLD-08 (1.31 bug kept behind a quirk)
Tests: new unit tests; golden hashes checked

## Goal
The quirk `classic.terrain-change-keeps-move-cost` chooses between the stored cost layers of T-012b and the derived layers of T-012, and the stored layers are refreshed only by the writes the quirk allows.

## Scope
- Option row `classic.terrain-change-keeps-move-cost` in the option registry (ADR-0260: kind `option`, default off, test-only content until ADR-0004).
- A game-level read of the quirk (ADR-0260 proposes game scope; the owner confirms). `Meta` or a registry read, whichever the owner picks.
- With the quirk on, a terrain write through `Tx` does not refresh a stored layer; with it off, the layer stays derived as in T-012.
- Refresh helper for the callers that may rewrite a stored layer: map generation, road building and city removal, through `Tx::set_move_costs`.

## Out of scope
- Road movement costs (WLD-07) beyond what the layer already carries (T-031).
- Real quirk content (blocked by ADR-0004).

## Acceptance criteria
- [x] With the quirk on, changing terrain through `Tx` leaves the stored cost layer unchanged; the layer is in the hash.
- [x] With the quirk off, the layer follows terrain as in T-012.
- [x] A rejected command or an inverse patch restores the hash.
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
- Decisions: ADR-0310 (game scope in `Meta::game_options`, read path, refresh no-op with the quirk off).
- Split from T-012b (ADR-0260). Road building and city removal refresh the stored layer only when their tickets land; they are not in this ticket.
