# T-053: Lobby and online game setup
Status: ready
Epic: Multiplayer v1
Depends on: T-047, T-049
Architecture: §7 Turns and multiplayer, §3 Commands and events ("Settings that change rules"), §17 Risks and open decisions
Requirements: NFR-01, LP-09, LP-15
Tests: AT-NFR-01 (online part)

## Goal
Players create, list and join online games with v1 options.

## Scope
- Server: create game with options (scheduler, battle policy, timer, seats as human/AI, wizard count 2–14, map size), list open games, claim a seat and receive its token; per-game rule options set by the host online (Strategic Combat Only per game, as §17 recommends).
- Simple accounts: display name + token stored in IndexedDB (no passwords in v1).
- UI: lobby list, create form, waiting room.
- Server games are kept in memory with periodic save snapshots to disk so a server restart can resume them.

## Out of scope
- Async play-by-cloud (later, T-128).

## Acceptance criteria
- [ ] Playwright: create an online game with 3 seats (2 human, 1 AI), two browsers join, the game starts.
- [ ] Server restart test resumes a game from its last snapshot + log.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
