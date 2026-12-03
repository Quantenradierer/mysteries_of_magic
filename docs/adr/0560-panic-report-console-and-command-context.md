# ADR-0560: Panic report: console line with the last command and hash, no new dependency

Status: proposed (provisional, written by T-028b; owner to accept)

## Context
T-028b asks that a core panic names the command and the state hash it died on. The browser build is `panic = "abort"` (architecture §14, `[profile.wasm]`): a panic traps, so no Rust code can turn it into a reply. `console_error_panic_hook` would do the console part, but it is a new dependency that needs its licence and advisory check, and it cannot report the command.

## Decision
- `mom-wasm` (feature `session`, `src/panic_report.rs`): `GameHandle::submit` records the submitted command bytes and the state hash before applying them. A panic hook formats them with the panic message and sends the text to a sink. The wasm build's sink is `console.error`, installed by the module's start function.
- No new dependency: the hook is `std::panic::set_hook`.
- The hash is the one the command was applied to (before it), not the hash after a half-applied command.
- The report is checked by a unit test that forces a panic inside `submit` (test builds only) and reads the sink.

## Consequences
- The reply cannot carry the report under `panic = "abort"`: the Worker's error reply is the generic trap text. The console line is the report. A reply-based report would need a different panic profile, which the size budget (ADR-0480) rules out.
- `GameHandle::submit` hashes the state once more per command. This is the cost of naming the hash; it is on the session build only, not the shipped core.
- The shipped core (`pnpm wasm`) is unchanged: same bytes, budget unchanged.
