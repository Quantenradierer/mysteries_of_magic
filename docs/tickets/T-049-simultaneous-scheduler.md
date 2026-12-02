# T-049: Simultaneous turns: scheduler, ready, turn timer
Status: ready
Epic: Multiplayer v1
Depends on: T-047
Architecture: §7 Turns and multiplayer (`mp.simultaneous`)
Requirements: NFR-01, LP-10
Tests: AT-MP-04

## Goal
All seats act at once; the turn ends when all are ready or the timer runs out.

## Scope
- `mp.simultaneous` scheduler in `mom-session` as an official module behind a game option.
- Commands applied in arrival order; `TurnReady` per seat; host timer turns expiry into logged default answers and a ready.
- End-of-turn phases that process wizards one by one use a seat order rotated each turn by a seeded shuffle (option, logged).
- Server support and a ready indicator in the UI.

## Out of scope
- Conflict rules (T-050), battles (T-051).

## Acceptance criteria
- [ ] AT-MP-04: with a 60 s timer, both ready ⇒ turn ends at once; next turn only one ready ⇒ ends when the timer runs out (server integration test with a mocked clock).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
