# T-040: Online sequential turns and hidden-information tests
Status: ready
Epic: Vertical slice
Depends on: T-039, T-031
Architecture: §7 Turns and multiplayer ("Network model")
Requirements: NFR-01, LP-09 (live online), NFR-03
Tests: AT-MP-02, AT-MP-03

## Goal
Two humans play sequential turns on the server; nobody learns what they cannot see.

## Scope
- Server-side enforcement of the sequential scheduler for remote seats.
- Message auditor test utility: records every byte sent to a seat and checks it against that seat's vision.

## Out of scope
- Simultaneous turns (T-049).

## Acceptance criteria
- [ ] AT-MP-02: human 2's move during human 1's turn is rejected; human 1's moves appear for human 2 only inside human 2's vision.
- [ ] AT-MP-03: over 5 turns no message to human 2 contains data about human 1's units or cities outside human 2's vision.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
