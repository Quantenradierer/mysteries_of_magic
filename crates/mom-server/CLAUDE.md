# mom-server

Native game host (architecture §7, ADR-03): axum + tokio WebSockets, one actor task per game owning a `SessionHost`. Not simulation: `std`, no rule maths, but it still uses the core's types.

- Create a game with `POST /games` (`CreateGame` JSON: a `GameSetup` and the seats). Each Local or Remote seat gets a random token. Join with `GET /games/{id}/ws?token=…`; an invalid token is 401 before the socket opens (ADR-0571).
- The seat comes from the connection, never from the payload. A `CommandEnvelope` naming another seat is refused with `BadInput`.
- Each seat gets only its filtered batches and its snapshot (ADR-0570). `Rejected` and `BadInput` go to the sender alone. Refused inputs change nothing.
- MessagePack with named fields and the `t` tag, as the Worker's replies; u64 values as decimal strings (ADR-0006).
- In-memory games only. No save, no reconnect beyond a new join replacing the old link (T-052, T-053).
- Config by environment variable (`MOM_SERVER_ADDR`). No JavaScript here.
