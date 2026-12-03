# T-023: mom-session: turn pipeline as data, SysPhase commands, phase hooks
Status: done
Epic: Core foundations
Depends on: T-022, T-017
Architecture: §7 Turns and multiplayer ("Classic turn pipeline"), §16 Roadmap ("Build first" item 10)
Requirements: TRN-01
Tests: new unit tests

## Goal
End of turn is an ordered list of named phases, each run as one logged `SysPhase` command.

## Scope
- `TurnPipeline` (mom-session): ordered phases, each naming its rule function; mods insert phases with `before`/`after` anchors (built in code from base and mod lists).
- `SysPhase { phase, rule }` (mom-core): runs the rule registered under `rule` once and raises `phase.<phase>`. Host-issued only.
- Test rules in mom-core (no-op, and a counter that visits wizards in ascending ID); test pipeline in `data/test-content/pipeline/`.

## Out of scope
- The real phase bodies (added by the tickets that own them).
- Window phases (the AI turn): T-023a.
- The pipeline as content (`turnPipeline` record through the loader): T-023b.

## Acceptance criteria
- [x] A mod inserting a phase after another runs it in that position (test).
- [x] Each phase produces exactly one log entry and hash checkpoint.
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [x] CI green: `pnpm check` and `cargo deny check` pass (WASM 364470 bytes gzip, budget 365000)

## Notes
The base pipeline order is a content decision; architecture §7 lists the reference order. Provisional decisions (SysPhase placement, log seat, failure handling): ADR-0440.
