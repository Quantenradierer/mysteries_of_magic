# T-023: mom-session: turn pipeline as data, SysPhase commands, phase hooks
Status: ready
Epic: Core foundations
Depends on: T-022, T-017
Architecture: §7 Turns and multiplayer ("Classic turn pipeline"), §16 Roadmap ("Build first" item 10)
Requirements: TRN-01
Tests: new unit tests

## Goal
End of turn is an ordered list of named phases held in data, each run as one logged `SysPhase` command.

## Scope
- `ruleConstants.turnPipeline`: ordered phase IDs with rule-function names; mods insert phases with `before`/`after` anchors.
- Each phase raises `phase.<name>`; rule functions registered by name.
- Window phases (like the AI turn) that wait for seats instead of running one command.
- Wizards processed in ascending wizard ID within a phase.
- Test pipeline in `data/test-content` with no-op and counter phases.

## Out of scope
- The real phase bodies (added by the tickets that own them).

## Acceptance criteria
- [ ] A mod inserting a phase after another runs it in that position (test).
- [ ] Each phase produces exactly one log entry and hash checkpoint.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The base pipeline order is a content decision; architecture §7 lists the reference order.
