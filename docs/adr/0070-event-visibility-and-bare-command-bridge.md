# ADR-0070: Event visibility assignment and the bare-command bridge

Status: proposed (provisional, written by T-008)

## Context

Architecture §3 gives every event a `Visibility` and says the session host filters on it, but it does not say which visibility each event gets, nor how the toy replays (which send bare `Command`s with no seat or seq) fit the envelope path. T-008 needed an answer for the toy commands.

## Decision

1. Each handler names the visibility of every event it emits. For the toy rules: `Spawned` and `Moved` carry `Tile { plane: 0, x, y }` at the tile where the unit now stands; `Rolled` and `TurnStarted` carry `All`. No toy rule emits `Owner`, because the seat-to-wizard link does not exist yet (T-008a).
2. The framework, not the handler, stamps each event with the envelope's `seq` and the turn after the command.
3. `GameState::apply(&Command)` stays as a bridge for replays and the WASM spike. It wraps the command in an envelope with seq 0, seat 0 and the current turn. Real sessions call `apply_envelope` (or `Simulation::apply`); the session host (T-022) assigns seq and seat.
4. Validation is read-only and runs before any write. Failures while applying roll back (ADR-0031).

Provisional: the owner may prefer that visibility is decided by the session host rather than the handler. Handler-decided visibility is the more reversible choice, because the host can still filter on the stored value.

## Consequences

- Golden hashes do not change: events and patches are outside the state hash.
- `Outcome` now carries the patch, so the WASM `Reply` grows by the patch bytes on every accepted command. Revisit when the session host decides what crosses the boundary (T-022, T-028).
- The WASM boundary still accepts a bare `Command` until T-028 moves it to the envelope.
