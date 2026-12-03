# ADR-0490: Window phases: waiting seats, window entries and their log format

Status: proposed (provisional, written by T-023a)

## Context

Architecture §7 makes the `aiTurn` phase a window, not one command: each AI seat's client sends its commands, then the phase closes. ADR-0440 put phases in host data and kept window phases out of T-023. T-023a adds them. The docs do not say which seats a window waits for, how a window's seat actions and its close are logged, or when the phases after it run.

## Decision

1. **A window is a `PhaseDef` with `window: true` and no rule.** A window phase's rule must be empty (`PipelineError::WindowRule`). The host does not issue a `SysPhase` for it, so it has no phase event and no `SysPhase` log entry.
2. **Waiting seats are the AI seats.** A window waits for the seats whose host controller is `ControllerKind::Ai`, in seat-ID order. The phase does not name seats, since content cannot know them. When no AI seat exists, the window has nothing to wait for and the cursor moves past it, unlogged.
3. **The window is open when the end of turn is due and the cursor is at it, with a waiting AI seat.** Opening logs nothing: replay reaches the same state from the log, because the cursor is set by the pipeline and the entries that precede it.
4. **Seat actions.** While the window is open, a waiting AI seat's commands are admitted whatever the turn order (setup and `Decide` keep their own rules). Its accepted command is logged as an ordinary `Command` entry with its hash. Other seats, and AI seats already finished, are refused with `NotYourTurn`.
5. **Close.** A seat signals done with `window_done`, logged as `Input::WindowDone` under its seat with the state hash (no state change). The window closes with its last waiting seat. The close is that last `WindowDone`, not a separate entry.
6. **After the close, the phases after it wait for `run_end_of_turn`.** The close does not run them, so each host input returns one batch. `run_end_of_turn` returns with no batch while a window is open.
7. **Failure.** A refused seat action changes nothing and is not logged, as for any command. The window stays open.

## Consequences

- No state field changes, so the golden hashes do not move. `mom-core` is untouched, so the WASM core build is unchanged. `mom-session` is not in the WASM build.
- `Input` gained `WindowDone` and `SessionError` gained `NotInWindow`; the TypeScript export changes (`packages/client-sdk/generated`).
- The window's seats come from the host's controller kinds, so an AI takeover (which changes a kind) changes the window's seats. The kinds are not logged, so a takeover mid-window is not yet replayable. Open with the AI takeover ticket.
- If the owner wants the phases after a window to run on close without a host call, `window_done` returns one batch per phase. Decide before the first client uses windows.
- If the owner wants window opens in the log, the entry is a new `Input` variant, and every log that has a window changes. Decide before saves exist (T-025).
- Content naming the waiting seats (a kind other than `Ai`) would need a window field in the pipeline content record (T-023b).
