# ADR-0260: movement-cost layers as state, and where the terrain-change quirk is read

Status: proposed (provisional, written by T-012b)

## Context

Architecture §9 says that with `classic.terrain-change-keeps-move-cost` on, the per-profile cost layers are state: serialised, hashed, and written only by map generation, road building and city removal (WLD-08). With it off they stay derived caches refreshed from terrain patches (T-012). The docs do not say how the layers are stored, what the quirk's default is, which scope it has (the option registry is per wizard, but the layers belong to the map), or how a whole-layer write is recorded in the patch log.

## Decision (T-012b, storage only)

1. **Storage:** `MapState::move_costs: BTreeMap<String, CostLayer>`, one entry per profile key. `CostLayer` (costs and portal cost) is serialised with the state. The map is empty unless its owner keeps the layers.
2. **Writes:** only `Tx::set_move_costs(profile, Option<CostLayer>)`. It records one `PatchOp::MoveCost` holding the encoded previous and new layer, so its inverse is exact. A layer with the wrong tile count is refused with `Reject::OutOfBounds` and writes nothing. No new `Reject` variant is added, so the boundary types stay as they are.
3. **Granularity:** whole-layer swaps, not per-tile patches. A full layer is one patch op; per-tile ops can follow when road building (WLD-07) needs them. The size of a whole-layer op is roughly the map's tile count in bytes, which is fine for classic maps.
4. **Hash:** the new field changes canonical bytes, so the golden fixture is re-recorded in this change (the command log and results are unchanged).

## Deferred to T-012c (not decided here)

- **The quirk row** `classic.terrain-change-keeps-move-cost`. Proposed: kind `option`, default **off** (derived, the T-012 behaviour), so no game changes until the owner chooses the Classic default. Off is the most reversible default. Reproducing a 1.31 behaviour is blocked by ADR-0004 for real content, so the row is test-only until then.
- **Scope.** The registry is wizard-scoped; the layers are map-level. Proposed: a game-level setting, read from one place, since a per-wizard read would make a map's cost depend on which seat asks. The owner should confirm.
- **Refresh rules.** Road building and city removal refresh the stored layer; terrain writes do not. Those callers arrive with their tickets (roads, city removal). Nothing enforces the caller list yet; it is a convention until then.

## Consequences

- With no stored layers (the default), a terrain change through `Tx` changes the hash and nothing else. This matches the quirk-off behaviour of T-012.
- With a stored layer, a terrain change through `Tx` leaves the layer as it was (AC of T-012b, tested).
- The owner should confirm the storage form, the whole-layer patch, and the quirk default and scope before T-012c.
