# ADR-0310: terrain-change quirk: game scope, read path and refresh rules (provisional, written by T-012c)

Status: proposed (provisional, written by T-012c)

## Context

ADR-0260 deferred three things to T-012c: the quirk row `classic.terrain-change-keeps-move-cost`, whether it is wizard- or game-scoped, and how the stored cost layers are refreshed. The docs (architecture §9, WLD-08) say the layers are state when the quirk is on and derived when it is off, but not where the setting is read from or what a terrain write does to a stored layer under each setting.

## Decision

1. **Row.** `classic.terrain-change-keeps-move-cost` is in the option registry as kind `option`, default `false`, scope `Game`. Its ID is the one ADR-0260 names. It is the only non-test row; `test:option/*` rows stay as they were (ADR-0150, ADR-0004).
2. **Scope and storage: game, in `Meta`.** The layers belong to the map, not to a wizard (ADR-0260), so the value is `Meta::game_options`, a map from registry ID to `OptionValue`, copied from the game-scoped defaults when the game is created. `OptionScope::Game` is new; `wizard_defaults` and `SetOption` ignore it.
3. **No command yet.** Nothing sets the game option through `Command`; state builders write it with `MetaWriter::set_game_options`. A `SetOption` for a game-scoped ID is refused with `UnknownOption` (no new `Reject` variant), so a wizard cannot change it. A command that sets game options belongs to the ruleset-lock ticket (T-025) or later.
4. **Read path.** `move_costs::layer_for(state, table, profile)` returns the stored layer when the quirk is on and one is stored; otherwise it builds the layer from current terrain (T-012). Stored layers are never read while the quirk is off.
5. **Terrain writes do not touch layers.** `Tx::set_tile` does not read the quirk. Quirk on: the stored layer stays (the read keeps using it). Quirk off: the read ignores it, so the layer follows terrain. This needs no table inside `Tx`.
6. **Refresh helper.** `move_costs::refresh(tx, table, profile)` rebuilds one profile's layer and stores it through `Tx::set_move_costs`. With the quirk off it writes nothing and returns `Ok`. Map generation, road building and city removal are its intended callers; their tickets adopt it. Nothing enforces the caller list yet.

## Consequences

- `Meta` gained a field, so every state hash moved. The golden fixture was re-recorded in T-012c; the commands and their results are unchanged.
- With the default (off), gameplay reads are the T-012 derived layers. No behaviour changes for existing callers.
- If the owner prefers a per-wizard or registry-only read, change `terrain_change_keeps_move_cost` and the `Meta` field; the read path and `refresh` stay the same.
- A stored layer left in state under the quirk-off setting is dead weight, not wrong: it is hashed, but no read uses it.
- The owner should confirm the scope (game), the default (off), and the no-op refresh under quirk off.
