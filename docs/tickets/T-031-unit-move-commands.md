# T-031: Unit commands: Move, Go To, Wait, Done, Sentry, unit cycle, vision on move
Status: ready
Epic: Vertical slice
Depends on: T-030, T-012a, T-011a
Architecture: §3 Commands and events, §9 Map ("Pathfinding and vision")
Requirements: UNT-07 (subset), TRN-02 (Go To), WLD-02, WLD-04, WLD-06
Tests: AT-UNT-07 (Move, Go To, Done, Sentry only), AT-WLD-02, AT-WLD-04, AT-WLD-05

## Goal
Players move stacks with validated commands; fog updates as they move.

## Scope
- `UnitMove { units, path }` validated against movement points (half points) and the cost layers; partial moves stop when points run out.
- `UnitOrder` with Go To (persisted, continued at turn start), Wait, Done, Sentry; a `unit_cycle` query that skips Done/Sentry/ordered units.
- Stack limit from `ruleConstants` (9).
- Vision stamped after each move; `revealed` flag on the outcome.

## Out of scope
- Patrol, Build Road, Purify, Meld, Build, Disband (T-061, T-062, T-068).

## Acceptance criteria
- [ ] Scenarios for AT-WLD-02, AT-WLD-04 and AT-WLD-05 (test terrain) through real commands.
- [ ] AT-UNT-07 subset: Move, Go To (continues next turn), Done and Sentry are accepted and executed; illegal paths rejected with a reason.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Moving into an enemy is T-035.
