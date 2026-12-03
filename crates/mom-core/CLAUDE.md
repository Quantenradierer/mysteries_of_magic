# mom-core

Simulation core: state, commands, events, canonical bytes and hash (architecture §1–§3).

- State (`state.rs`) is entity tables plus `Meta`, RNG streams and the map (`mom-map::MapState`, embedded as `GameState::map`). Rows are minimal; later tickets add fields.
- Map writes go only through `Tx::set_tile(TileRef, LayerKey, value)`, which records a `PatchOp::Tile`, and seat fog through `Tx::set_fog`, which records a `PatchOp::Fog`. Map geometry and wrap live in `mom-map`.
- Vision (`vision.rs`): `stamp_vision(tx, seat, sources)` takes `VisionSource { tile, radius }` from the caller and writes only the fog cells that change. It does not read units, cities or spells yet (T-031 and later).
- Writes go only through `Tx` (`tx.rs`), which records each write as a `PatchOp` with the previous value (`patch.rs`). `Patch::inverse` undoes a command exactly. Keys and rows are stored as postcard bytes (ADR-0030).
- Rule code reads `tx.state()` and writes through `Tx`; the toy commands (spawn, move with east–west wrap, roll, end turn) are the only rules so far. Visibility of toy events: ADR-0070.
- `Unit.c` is the open component map (`Components`, ADR-0120). Write one key with `UnitWriter::set_component`, which records one `Set` op on field `c`.
- Ids come from `meta.next_id` through `Tx::create_*`; they are never reused.
- RNG draws go through `Tx::draw_die(name, key, sides)`; a stream is created on first use from `stream_seed(meta.seed, name, key)`. Streams are independent.
- Commands arrive in a `CommandEnvelope` and go to one `CommandHandler` per kind (`handler.rs`). `validate` reads only; `apply` writes through `Tx` and names each event's `Visibility`. The framework stamps seq and turn.
- A rejected command must leave the hash unchanged: `apply_envelope` rolls back any writes made before the rejection (ADR-0031).
- Decisions (`decision.rs`): a rule opens a `Decision` row with `decision::open` and stops; `Decide` removes it and resumes the rule through the continuation registered for its kind. Only the decision's seat answers; `answer_default` answers with the default from that seat. The core stores deadlines and never reads the clock (ADR-0130).
- Wizard options (`options.rs`, ADR-0150): the registry holds test content only; a wizard's values live in `Wizard::options` and start at the registry defaults. Change one only through `SetOption` (`WizardWriter::set_option`). `enabledIf` gates are stored, not evaluated, until T-014.
- Portals (`portal.rs`, ADR-0180): each end is a `Site` with `portal_to`; create both through `Tx::create_portal`, read with `GameState::portals_at`.
- Canonical bytes are postcard over the state; anything serialised must be fixed-width and ordered.
- Boundary types derive `ts_rs::TS` behind the export-only `ts` feature (`pnpm types`). That feature drops `no_std`; the shipped and WASM builds never enable it. u64 fields on the boundary cross as decimal strings (ADR-0006).
- Debug commands (`debug.rs`, `Command::Debug`) are refused unless the game was made with `GameState::new_debug` (`Meta.debug`, hashed and saved). Every op writes through `Tx`; each emits `debug.applied`. Gold crosses as a decimal string (ADR-0140).
- `tests/golden.rs` replays a fixed log; the browser spike (`packages/client-web`) runs the same log and the hashes must match.
- Stored movement-cost layers (WLD-08, T-012b): `Tx::set_move_costs(profile, Option<CostLayer>)` records one `PatchOp::MoveCost` with the encoded previous and new layer (ADR-0260).
- Terrain-change quirk (`move_costs.rs`, WLD-08, T-012c, ADR-0310): `classic.terrain-change-keeps-move-cost` is a game-scoped option in `Meta::game_options` (default off). Read cost layers through `move_costs::layer_for`, which uses the stored layer only when the quirk is on; `move_costs::refresh` stores a rebuilt layer only when it is on.
