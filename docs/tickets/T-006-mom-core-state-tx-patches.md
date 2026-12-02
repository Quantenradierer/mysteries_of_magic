# T-006: mom-core: entity tables, Tx with recorded patch ops, inverse, RNG streams in state
Status: done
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
- [x] Applying a command's patch inverse restores the previous hash (unit tests for each op kind).
- [x] Drawing from one stream does not change another stream's next value (test).
- [x] Golden fixture re-recorded on purpose; native and browser agree.
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
No `usize` in any serialised field. Update `crates/mom-core/CLAUDE.md`.

Built as follows (see the ADRs):
- Golden hashes re-recorded: the state shape changed, and the hash covers the whole state. The core RNG stream keeps its seed.
- Patch rows and keys are postcard bytes, and `Set` records whole rows (ADR-0030). Field-level ops come with T-007.
- A rejected command rolls back its writes with the patch inverse (ADR-0031).
- `Tx::state()` gives rule code the read view; rule code takes `&mut Tx`, not `&GameState` plus `&mut Tx`, because `Tx` borrows the state.
- `destroy` is `Tx::remove`. `RngStreams` is a `Table<StreamKey, Rng>`. Streams are created on first draw.
- `CondId` was added to `mom-std` (`ids.rs`), since the ID list lacked it.
- Size: about 650 non-test lines, above the ~400 guideline. No green cut under 400 kept the golden replay green, so the ticket was not split.
