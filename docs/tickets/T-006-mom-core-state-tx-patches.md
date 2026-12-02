# T-006: mom-core: entity tables, Tx with recorded patch ops, inverse, RNG streams in state
Status: ready
Epic: Core foundations
Depends on: T-005a
Architecture: §2 Game state model ("Writes, patches and diffs"), §4 Determinism ("Random streams")
Requirements: NFR-03
Tests: golden replay (re-recorded), new patch inverse tests

## Goal
Replace the toy state with the real `GameState` shape: ordered entity tables written only through a transaction that records reversible patch ops.

## Scope
- `GameState { meta, rng, wizards, cities, units, items, enchantments, sites, conditions, battles, decisions, map(placeholder), ext }` with minimal fields per entity (extend later tickets).
- `Tx` holding `&mut GameState` privately; rule code gets `&GameState` + `&mut Tx`. Hand-written setters for the fields the slice needs; `create_*` takes IDs from `meta.next_id`, never reused; `destroy`.
- `PatchOp` (`Create`, `Delete`, `Set`, `Tile`) with previous values; `Patch::apply` and `Patch::inverse`.
- `RngStreams { BTreeMap<StreamKey, Rng> }` in state, seeded with `stream_seed(game_seed, name, key)`; combat streams keyed by battle ID.
- Canonical bytes (postcard) and `hash()`; port the toy commands onto the new state and re-record `fixtures/golden-replay.json` (browser test included).

## Out of scope
- Generated setters (T-007), the command registry (T-008).

## Acceptance criteria
- [ ] Applying a command's patch inverse restores the previous hash (unit tests for each op kind).
- [ ] Drawing from one stream does not change another stream's next value (test).
- [ ] Golden fixture re-recorded on purpose; native and browser agree.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
No `usize` in any serialised field. Update `crates/mom-core/CLAUDE.md`.
