# ADR-0270: Timeout atomicity, out-of-turn timeouts and replay

Status: proposed (provisional, written by T-022a)

## Context

Architecture §7 gives the scheduler `timeout(seat)` with the comment "answers pending decisions with defaults", and ADR-0230 makes `Timeout` a host-only input. The docs do not say: whether a timeout must be all-or-nothing, whether it may readies a seat whose turn has not come, or how a log replays a `Timeout` entry that follows several `Decide` entries.

## Decision

1. **All or nothing.** `SessionHost::timeout` answers the seat's open decisions in decision-ID order, each as a logged `Decide` from the seat, then logs `Timeout`. If any answer is refused, the state, the log and `next_seq` are restored to their values before the call.
2. **Out of turn is allowed.** A timeout readies the seat whatever the turn order (the host gives up on the seat, not on its turn). A seat that is readied before its turn is skipped, as a `TurnReady` from it would be.
3. **`Timeout` replays as a readiness step.** The `Decide` entries before it are replayed as commands; the `Timeout` entry itself is refused on replay (`SessionError::OpenDecisions`) if the seat still has a decision open, so a log cannot skip the answers.
4. **Default readiness.** `TurnScheduler::timeout` defaults to `ready`; no scheduler overrides it yet.

## Consequences

- No change to `mom-core`, its commands or the golden hashes.
- A timeout is one host call that may write several log entries; a client that shows the log sees the defaults before the seat is marked ready.
- If the owner wants timeouts only for the active seat, rule 2 changes to a refusal (`NotYourTurn`), and rule 3 is unchanged.
