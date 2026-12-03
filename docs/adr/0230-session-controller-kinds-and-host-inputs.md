# ADR-0230: Session controller kinds and host-only inputs

Status: proposed (provisional, written by T-022)

## Context

Architecture §3 lists `TurnReady` among the `Command` variants and §7 gives the scheduler `ready`, `timeout` and `next` (`SysPhase` is issued by the scheduler). The core `Command` enum has none of these yet. §2 and the core's `SeatController` have four kinds (local, remote, AI, empty), but §7 also needs a passive seat that sends `TurnReady` at once. T-022 must give the sequential scheduler something to schedule, and it must keep shared core crates unchanged.

## Decision

1. **Controller kinds are host state.** `mom-session` keeps a `ControllerKind` per seat (`Local`, `Remote`, `Ai`, `Passive`, `Empty`) that the scheduler reads. `mom-core`'s `SeatController` stays the setup record that fixes `rule_profile`; it is not extended. AI takeover changes the host's kind only, as §7 asks.
2. **`TurnReady` and `Timeout` are host inputs**, carried in the session log as `Input` entries beside core commands. They change the scheduler, not the state, so the core `Command` enum and its golden log are unchanged. T-022 ships `TurnReady`; `Timeout` lands with T-022a (see ADR-0270).
3. **Passive seats are left out of the sequential order.** Their turn is over from the start, which is the same as sending `TurnReady` immediately, and it needs no log entry.
4. **`SysPhase` is not added here.** `Boundary::EndOfTurn` is what `next` returns when every acting seat is ready. T-023 turns it into a `SysPhase` command when the phase pipeline lands.
5. **Setup commands and `Decide` bypass turn order.** The core checks the setup window and decision ownership.

## Consequences

- No change to `mom-core` or to the golden hashes. `mom-wasm` does not depend on `mom-session`, so the WASM size is unchanged. The ts-rs export of the host's boundary types is split to T-022b, so this ADR's decisions reach TypeScript only after that.
- Two places hold a seat's kind (the core setup record and the host). The host's copy decides who may act; `rule_profile` decides how rules play. If the owner wants one source, the host can read `SeatController` once `Passive` is added to it.
- If the owner prefers `TurnReady` as a core `Command`, the `Input::TurnReady` log entry moves into `Command` and the replay format changes. That is cheap now and expensive after saves exist (T-025).
