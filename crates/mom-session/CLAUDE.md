# mom-session

Session host: seats in, one ordered command log out (architecture §3, §7). Not part of the core WASM yet; T-028 links it into the browser Worker.

- `SessionHost::submit(seat, cmd)` takes the seat from the transport, never from the payload. It assigns `seq`, asks the scheduler to admit, checks the seat has a wizard (setup commands excepted), then calls `GameState::apply_envelope`.
- Refused inputs (host or core) change nothing, are not logged and take no `seq`. Accepted inputs are logged with the hash they produced. `SessionHost::replay` must reproduce every entry (seq, seat, input, hash).
- Window phases (T-023a, ADR-0490): a `PhaseDef` with `window: true` and no rule. The window is open when the end of turn is due, the cursor is at it and an AI seat (`ControllerKind::Ai`) has not finished. Its seats act in the window (logged as `Command`), and each finishes with `window_done` (logged as `WindowDone`). The phases after it run on the next `run_end_of_turn`.
- `TurnReady` is a host input (`Input`), not a core command. It changes the scheduler only. `Timeout` is a host-only input (`SessionHost::timeout`, ADR-0270): it answers the seat's open decisions with their defaults as logged `Decide` entries, then readies the seat.
- `TurnScheduler` admits by turn. `classic.sequential` orders the Local and Remote seats by seat ID. Passive seats are left out of the order (they never block). AI and Empty seats never act here. `SetSeat`, `CreateWizard` and `Decide` bypass turn order (the core checks setup and decision ownership).
- Controller kinds are host state (`ControllerKind`), not `mom-core`'s `SeatController`, which is the setup record that fixes `rule_profile`. AI takeover changes the host's kind only. See ADR-0230 (provisional).
- No clock. Rules never read a seat's kind; they read `rule_profile`.
- `view` projects a seat's view (ADR-0320). `filter::filter` keeps it current from a core patch: only changed rows are sent, and a seat's own sight change re-checks positional rows (ADR-0370). Filters read state and write views only, never state. `filter::filter_events` keeps the events a scope may see, by `Visibility`, in order (ADR-0400).
- u64 fields (`seq`, `hash`) serialise as decimal strings (ADR-0006). The boundary types (`ControllerKind`, `Input`, `LogEntry`, `HostMsg`, `SessionError`) export to TypeScript behind the `ts` feature (`pnpm types`); keep that feature export-only, never in WASM.
- Determinism properties (T-026) live in `crates/mom-persist/tests/determinism.rs`, not here, because save and load need `mom-persist`. Its `command()` strategy is the generator: a new command joins by adding one arm there (with the seat it needs), and `DebugOp` arms join the same way. Refused steps are fine; the properties only see the admitted log.
- End of turn is not in the generator: with no pipeline phases it leaves no log entry, so replay cannot reproduce it (ADR-0510, T-023c). Until that lands, do not add a generated end-of-turn step.
