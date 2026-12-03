# ADR-0510: A turn with no pipeline phases leaves no log entry

Status: proposed (provisional, agent-written; owner to accept)

## Context
T-026 found that the session host cannot replay a game past its first end of turn when the turn pipeline is empty. `SessionHost::sequential` starts with `TurnPipeline::default()` (no phases), and nothing in the shipped code sets a pipeline yet. `run_end_of_turn` then only calls `finish_turn`, which moves the scheduler on and logs nothing. Replay (`SessionHost::replay`) and save load (`mom-persist::load`) cannot see that turn change: the next logged command is refused with `NotYourTurn`.

Repro (as a probe, not committed): two humans, `TurnReady` for both, `run_end_of_turn`, one `Spawn` by seat 0, then `save` and `load` gives `Replay(Rejected { index: 6, error: NotYourTurn })`.

Turns with phases are logged (each `SysPhase` is an entry) and replay correctly. Only the empty pipeline is affected.

## Decision (provisional)
Record every end of turn in the log, so the log alone rebuilds the turn order whatever the pipeline. Add a host-only input `Input::TurnEnd`, logged by `run_end_of_turn` before the phases when there are no phases (or always, with the phases after it). Replay applies it by calling `run_end_of_turn`, and checks the recorded seq and hash.

This is the most reversible option: it changes only the host's log, not the core, the command set or the state hash. Nothing is saved in the wild yet (FORMAT 2 is unreleased), so no migration is needed. It needs TS types regenerated (`pnpm types`) and a note in the save format if the owner wants `FORMAT` bumped.

The alternative, requiring a non-empty pipeline (the base pipeline as default content, see T-023b), also fixes the replay but makes "no phases" impossible by construction. It leaves the replay ambiguous if a mod removes every phase. The owner may prefer it; it would supersede this ADR.

## Consequences
- Ticket T-023c implements the chosen option and adds the repro above as a regression test.
- T-026's generator leaves out end-of-turn steps until T-023c is done; its properties cover turn 1 and the timeouts.
- Until T-023c merges, no saved game can continue past its first end of turn.
