# T-022a: mom-session: decision timeouts and the Timeout input
Status: ready
Epic: Core foundations
Depends on: T-022, T-009
Architecture: §7 Turns and multiplayer ("Timeouts"), §3 Commands and events
Requirements: TRN-01
Tests: new unit tests

## Goal
When the host gives up on a seat, its open decisions are answered with their defaults and the seat is marked ready, all in the log.

## Scope
- `Input::Timeout` (host-only, like `TurnReady`).
- `SessionHost::timeout(seat)`: for each open decision of the seat, submits `Decide` with its default option (logged), then logs `Timeout` and readies the seat.
- `TurnScheduler::timeout` with the default `ready` behaviour.
- Replay accepts `Timeout` entries.

## Out of scope
- Any clock or timer (the host calls `timeout` from outside; no time enters the core).
- AI takeover (T-094 and the AI window of T-023).

## Acceptance criteria
- [ ] A timeout answers every open decision of the seat with its default, each logged as `Decide` before the `Timeout` entry, and the seat is then ready.
- [ ] After a timeout, `next` reports the end-of-turn boundary once every acting seat is ready.
- [ ] A log containing a timeout replays on a fresh host to the same hashes.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The default option of each decision comes from `decision::answer_default` (T-009). ADR-0230 (provisional) already covers host-only timeout inputs.
