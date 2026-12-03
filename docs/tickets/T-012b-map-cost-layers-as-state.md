# T-012b: mom-core: cost layers as state behind classic.terrain-change-keeps-move-cost
Status: done
Epic: Core foundations
Depends on: T-012, T-009b
Architecture: §9 Map ("Pathfinding and vision", last paragraph)
Requirements: WLD-08 (1.31 bug kept behind a quirk)
Tests: new unit tests; golden hashes checked

## Goal
With the quirk on, the per-profile cost layers are game state: serialised, hashed, and rewritten only by map generation, road building and city removal, so a terrain change keeps the old movement cost.

## Scope
Narrowed on the branch (split to T-012c, see Notes):
- A cost-layer store in `mom-core` state (`MapState::move_costs`), written only through `Tx::set_move_costs` (recorded `PatchOp::MoveCost`, inverse).
- The store is empty by default, so with no stored layers the derived layers of T-012 are unchanged.

## Out of scope
- Road movement costs (WLD-07) beyond what the layer already carries (T-031).
- The quirk row in the option registry and the quirk read; refresh rules for road building and city removal (T-012c).

## Acceptance criteria
- [x] A stored cost layer is kept when terrain changes through `Tx`, and it is in the hash (`terrain_change_through_tx_keeps_the_stored_cost_layer`, `a_cost_layer_is_state_and_enters_the_hash`).
- [x] With no stored layer, the layer follows terrain as in T-012 (derived; `refreshing_touched_tiles_matches_a_full_rebuild` in `mom-map/tests/path.rs`, unchanged).
- [x] A rejected write, a rollback and an inverse patch restore the hash (`inverse_of_a_cost_write_restores_the_hash`, `rollback_of_a_cost_write_restores_the_hash`, `a_layer_of_the_wrong_size_is_refused_and_writes_nothing`).
- [x] Golden hashes re-recorded on purpose in this change, reason in the commit message and in the fixture's description.
- [x] CI green: `pnpm check` and `cargo deny check` pass (see the commit report)

## Notes
- Storage form, whole-layer patches and the deferred decisions are in ADR-0260 (provisional). The quirk default and scope are open for the owner.
- Split: the quirk row and its read, and the refresh rules for road building and city removal, are T-012c.
