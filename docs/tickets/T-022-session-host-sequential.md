# T-022: mom-session: game host, command log, controllers, sequential scheduler
Status: ready
Epic: Core foundations
Depends on: T-008a, T-009
Architecture: §7 Turns and multiplayer (`TurnScheduler`), §3 Commands and events, §16 Roadmap ("Build first" item 3)
Requirements: TRN-01
Tests: new unit tests

## Goal
Every game, even single-player, runs through a session host that orders commands into a log.

## Scope
- New crate `crates/mom-session` (`CLAUDE.md`).
- `SessionHost`: assigns `seq`, authenticates seat → wizard, calls `Simulation::apply`, appends to the log with the hash.
- `TurnScheduler` trait (`begin`, `admit`, `applied`, `ready`, `timeout`, `next`); `classic.sequential` (human seats in seat order, then the end-of-turn phases).
- Controller kinds per seat: local, remote, AI, passive (sends `TurnReady` immediately), empty.
- `HostMsg` batch type (events + patch + hash), ts-rs exported.

## Out of scope
- The phase pipeline content (T-023), view filtering (T-024).

## Acceptance criteria
- [ ] A command from a seat whose turn it is not is rejected with `not_your_turn`.
- [ ] Replaying the log on a fresh host gives the same hash after every command.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Time never enters the core: timers live in the host and turn into commands.
