# ADR-0570: Server wire format and per-seat filtered batches

Status: proposed (provisional, written by T-039; owner to accept)

## Context
T-039 puts the session host behind a native WebSocket server (ADR-03, architecture §7). The server must talk to clients with the same MessagePack bytes the browser Worker uses, and each seat must receive only what its view may show (ADR-0320, ADR-0370, ADR-0400). The Worker's `SessionReply::Ok` carries the unfiltered `HostMsg`, which a server must not send to a seat.

## Decision
- Messages are MessagePack with named fields and the `t` tag, as the Worker's replies (`rmp_serde::to_vec_named`). u64 values (`seq`, `hash`) cross as decimal strings (ADR-0006).
- Server to client, `ServerMsg`:
  - `Snapshot`: the seat's view when it joined (rows and terrain, the same shape as the Worker's `SeatViewWire`), the next `seq` and the state hash.
  - `Batch`: one accepted input as this seat sees it. Its events are `filter_events` for the seat; its patch is `filter` against the seat's own previous view, which the server then advances with `apply`. Every connected seat gets a batch for every accepted input.
  - `Rejected { error }` and `BadInput { message }`: to the sender only. A refused input takes no `seq` and changes nothing.
- Client to server: a MessagePack `CommandEnvelope`. The seat is the connection's (ADR-0571). An envelope naming another seat is refused with `BadInput`, not silently re-seated.
- `SessionReply` stays in `mom-wasm`; the server does not reuse `Ok(HostMsg)` because its batches are filtered.
- Turn-control inputs (`TurnReady`, end of turn, timeouts) are not on the wire yet; T-040 adds them.

## Consequences
- Hidden information stays on the server: a test compares each seat's batch against a local replica filtered for that seat (`crates/mom-server/tests/ws.rs`).
- A client that joins late gets a snapshot, not a replay of the log. Reconnect and seq acknowledgement are T-052.
- The envelope's own `seq` and `turn` fields are ignored; the host assigns `seq`.
