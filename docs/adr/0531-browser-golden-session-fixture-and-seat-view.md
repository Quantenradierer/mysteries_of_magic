# ADR-0531: Browser golden through the session host, CoreClient protocol and seat view wire

Status: proposed (provisional, written by T-028; owner to accept)

## Context
T-028 wants the Playwright golden test to go through `CoreClient` and the session-host `GameHandle` (ADR-0530). `fixtures/golden-replay.json` is a toy `GameState` log with no seats or wizards, so the session host would refuse it. Re-recording it as a session log would change a shared golden file that native tests guard. The session-level fixture `fixtures/save-replay.json` already holds a recorded session (controllers, setup commands, seats) with its final hash.

## Decision
- The browser golden test replays `fixtures/save-replay.json` (its setup and log, seat by seat) through `CoreClient`, and checks the final hash against the fixture. `golden-replay.json` stays checked natively (`mom-core`) and under Node (`golden-node.mjs`, shipped core). Per-step session hashes are not checked in the browser; a per-step session golden is a follow-up if the owner wants it.
- Protocol (`packages/client-sdk/protocol.ts`): one request per call with a numeric id; byte fields are transferred buffers; the Worker handles requests strictly in arrival order. Requests: `init` (setup, controllers as MessagePack pairs), `submit(seat, cmd)`, `seatView(seat)`, `hash`.
- Seat view wire (`SeatViewWire`, MessagePack, exported to TypeScript): entity rows as `(table, key bytes, row bytes)` and terrain as `(tile, terrain)`, both in key order. It is the projection of `mom-session::view::project` for one seat (ADR-0320). Explain is not part of this ADR (T-028a).

## Consequences
- The browser golden covers the session host, the seat view and the boundary codec for the recorded game. It does not cover the toy core's per-step hashes in the browser.
- Any change to `SeatViewWire` or `SessionReply` shows in `packages/client-sdk/generated` (`pnpm types:check`).
