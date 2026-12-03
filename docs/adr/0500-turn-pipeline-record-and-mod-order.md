# ADR-0500: Turn pipeline content record and mod phase order

Status: proposed (provisional, written by T-023b)

## Context

ADR-0440 keeps the turn pipeline outside the loader: the list lives in a test file until a content
record kind carries it. Architecture §7 calls it `ruleConstants.turnPipeline`, but `ruleConstants`
holds only integers (`BTreeMap<String, i64>`), and a phase is a name, a rule and an anchor. T-023b
must choose a record shape, and the docs do not say where mod phases go relative to base phases.

## Decision

1. **A separate record kind, `turnPipeline`.** Its ID is `namespace:turnPipeline/name`, like every
   other record. It holds `phases`, a list of `{ id, rule, before?, after? }`. It is not a
   `ruleConstants` field, so the integer-only table does not change. The architecture's
   `ruleConstants.turnPipeline` wording is superseded by this record.
2. **Base and mod phases are split by anchor.** A phase with neither `before` nor `after` is a
   base phase. A phase with one of them is a mod phase, inserted by `TurnPipeline::build`. A phase
   with both is passed on and refused there (`BadAnchor`).
3. **Canonical order, not load order.** Base phases are taken in record ID order, then in the order
   they appear inside each record. Mod phases follow the same rule. The loader's rule is kept: load
   order never changes the result. Two mod phases inserted at the same anchor therefore run in the
   order of their record IDs, not in the order the mods were listed. This is the most reversible
   choice; the owner may prefer load order, which would need the load order in `Content`.
4. **The record is validated by the loader only for shape.** Anchors, duplicate IDs and unknown
   anchors are checked where the pipeline is built (`mom-session`), as ADR-0440 already does.
5. **The test list moves.** `data/test-content/pipeline/turn-pipeline.json` becomes the record
   `test:turnPipeline/classic` in `data/test-content/content/pipeline.json`. The Classic base order
   is still out of scope (a content decision).

## Consequences

- `mom-modhost` gains `Record::TurnPipeline`, `TurnPhase`, and `turn_pipeline_phases`, which splits
  the phases into base and mod lists. `mom-modhost` has `mom-session` as a dev-dependency only, so
  the WASM core build is unchanged.
- `data/schemas/1/turnPipeline.json` is generated and committed, and `record.json` changes.
- No state field changes and no golden hash moves: the pipeline is host data (ADR-0440, point 2).
- A caller must still convert `TurnPhase` into `mom-session`'s `PhaseDef`. That glue belongs to the
  host that builds a game (T-028 or later), not here.
- The owner should confirm point 3 before any real mod inserts phases, because it fixes the order
  that saves and replays depend on.
