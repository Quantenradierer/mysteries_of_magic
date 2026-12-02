# T-052: Reconnect and AI takeover
Status: ready
Epic: Multiplayer v1
Depends on: T-047
Architecture: §7 Turns and multiplayer ("Reconnect, AI takeover, async, spectators, replays")
Requirements: LP-12, NFR-01
Tests: AT-MP-07

## Goal
A dropped player can come back; meanwhile an AI plays their seat without changing their wizard's rules.

## Scope
- Client acknowledges `seq`; on reconnect the host sends a seat snapshot, pending decisions and events since the last acknowledged `seq`.
- Grace period (default 60 s, configurable) then the seat's controller switches to its AI profile (passive until the AI epic lands) on the server thread pool; reclaim at the next command boundary.
- `rule_profile` never changes (test).

## Acceptance criteria
- [ ] AT-MP-07: disconnect human 2 for 90 s ⇒ AI takes the seat after 60 s; on reconnect human 2 gets the seat back with the current state (server test with mocked clock).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
