# T-023b: mom-modhost: turn pipeline as a content record
Status: done
Epic: Core foundations
Depends on: T-023, T-019
Architecture: §6 Mod system ("Data mods in detail"), §7 Turns and multiplayer ("Classic turn pipeline")
Requirements: TRN-01
Tests: new unit tests

## Goal
The turn pipeline is read from content, so mods insert phases through the public loader like any other data.

## Scope
- A `turnPipeline` record kind (or a list field on `ruleConstants`, decided with the owner) read by the loader and handed to `TurnPipeline::build`.
- Move `data/test-content/pipeline/turn-pipeline.json` into `content/` as that record.
- A test that a second test mod inserts a phase through its own content and that the loaded pipeline has the mod's order.

## Out of scope
- The base Classic order (a content decision; architecture §7 lists the reference order).

## Acceptance criteria
- [x] The test content mod loads its pipeline through the public loader (test).
- [x] A test mod's inserted phase runs in its anchored position (test).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Decided in ADR-0500 (provisional): a `turnPipeline` record kind, base and mod phases split by anchor, mod order by record ID.
`ruleConstants.values` is `i64` only and rejects unknown fields (mom-modhost), so the record needs a loader change. Owned by the modhost work (T-020a builder area); coordinate with the orchestrator before starting.
