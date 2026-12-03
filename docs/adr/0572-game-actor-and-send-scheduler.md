# ADR-0572: One actor per game, in memory, with a `Send` scheduler

Status: proposed (provisional, written by T-039; owner to accept)

## Context
ADR-03 says each live game is a tokio task that owns its state. The session host holds a boxed `TurnScheduler`, which was not `Send`, so the host could not move into a task.

## Decision
- Each game is one tokio task (`run_game`) that owns its `SessionHost`. Connections talk to it through an unbounded channel; inputs are handled one at a time, so the log is the arrival order. The task is spawned by `create_game`, so it needs a running tokio runtime.
- The registry (`Server`) maps game IDs (a counter from 1) to the actor's sender and the game's tokens. It lives in memory only: no save, no restart recovery (T-054, T-053).
- `TurnScheduler` gains a `Send` supertrait. This adds no behaviour and no code path to the core WASM build; the existing scheduler is already `Send`.
- `mom-session`'s `u64_as_string` module is public so the wire types share the ADR-0006 encoding.
- The server does not read the clock. Turn timers, if any, come with T-040 as host inputs.

## Consequences
- Games are never removed: the registry holds each actor's sender, so an actor runs until the process exits. Memory grows with the number of games created; that is accepted for this slice.
- Batches are sent in order to each connected seat's channel; a slow client buffers in memory (unbounded). Backpressure is a later decision.
