# mom-session

Session host: seats in, one ordered command log out (architecture §3, §7). Not part of the core WASM yet; T-028 links it into the browser Worker.

- `SessionHost::submit(seat, cmd)` takes the seat from the transport, never from the payload. It assigns `seq`, asks the scheduler to admit, checks the seat has a wizard (setup commands excepted), then calls `GameState::apply_envelope`.
- Refused inputs (host or core) change nothing, are not logged and take no `seq`. Accepted inputs are logged with the hash they produced. `SessionHost::replay` must reproduce every entry (seq, seat, input, hash).
- `TurnReady` and `Timeout` are host inputs (`Input`), not core commands. They change the scheduler only. A timeout first logs a `Decide` with each open decision's default, then the `Timeout` entry.
- `TurnScheduler` admits by turn. `classic.sequential` orders the Local and Remote seats by seat ID. Passive seats are left out of the order (they never block). AI and Empty seats never act here. `SetSeat`, `CreateWizard` and `Decide` bypass turn order (the core checks setup and decision ownership).
- Controller kinds are host state (`ControllerKind`), not `mom-core`'s `SeatController`, which is the setup record that fixes `rule_profile`. AI takeover changes the host's kind only. See ADR-0230 (provisional).
- No clock: timers call `timeout` from outside. Rules never read a seat's kind; they read `rule_profile`.
- Boundary types (`ControllerKind`, `Input`, `LogEntry`, `HostMsg`, `SessionError`) derive `ts_rs::TS` behind the export-only `ts` feature (`pnpm types`). u64 fields cross as decimal strings (ADR-0006).
