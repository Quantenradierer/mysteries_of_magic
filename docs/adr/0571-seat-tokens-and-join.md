# ADR-0571: Seat tokens and joining a seat

Status: proposed (provisional, written by T-039; owner to accept)

## Context
A WebSocket must say which seat it is, and the seat must come from the connection and never from the payload (architecture §7; `mom-session` takes the seat from the transport). Lobby accounts and login are not in scope (T-053), but a seat must not be joinable by guessing.

## Decision
- `POST /games` returns one token per Local or Remote seat: 128 bits from the OS random source (`getrandom`), hex-encoded. Ai, Passive and Empty seats get none. The tokens are returned once, in the create reply, and kept only in the game's registry.
- `GET /games/{id}/ws?token=…` joins the seat that owns the token. The token is checked before the upgrade: 404 for an unknown game, 401 for a token that is not one of its seats'.
- The token is a query parameter because browsers cannot set headers on a WebSocket. Query strings can end up in access logs; the server logs nothing of the kind and a later ticket should move the token to a first message or a cookie.
- A second join for a seat replaces the first connection's link; the old connection then ends. Reconnect proper is T-052.
- Token comparison is plain string equality, not constant time. The tokens are 128-bit random and each is checked once per connection; revisit with auth in T-053.

## Consequences
- Each seat's token is its only credential in this slice: a leaked token lets its holder play that seat. Accounts replace this in T-053.
- The server is the only place tokens exist; the core and the client see seats, not tokens.
