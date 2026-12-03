# T-039: mom-server: axum WebSocket host, game actor, seat tokens
Status: ready
Epic: Vertical slice
Depends on: T-024a, T-024b, T-025
Architecture: §7 Turns and multiplayer (ADR-03, "Network model"), §15 Project structure
Requirements: NFR-01
Tests: new integration tests

## Goal
A native server hosts a game and talks to clients with the same MessagePack bytes the Worker uses.

## Scope
- New crate `crates/mom-server` (`CLAUDE.md`): axum + tokio; one tokio task per game owning a `SessionHost`.
- Create game (from a `GameSetup` JSON), join with a seat token, WebSocket carrying `CommandEnvelope` in and `HostMsg` batches out; seat view snapshot on join.
- Each seat receives only its filtered patches and events (T-024a, T-024b).
- In-memory games only; config by env vars; `cargo run -p mom-server`.

## Out of scope
- Lobby UI and persistence of server games (T-053), reconnect (T-052).

## Acceptance criteria
- [ ] Integration test with two WebSocket clients: both join, one submits a command, each receives its own filtered result.
- [ ] Invalid token is refused.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
No JavaScript on the server.
