# T-035: Attack command and battle table
Status: ready
Epic: Vertical slice
Depends on: T-031
Architecture: §10 Tactical combat, §7 Turns and multiplayer ("Conflict rules": no battle by race), §16 Roadmap ("Build first" item 8)
Requirements: UNT-08 (stack vs stack), CMB-01
Tests: AT-UNT-08 (stack vs stack only)

## Goal
An explicit attack on an enemy stack creates a battle record; battles live in a table so several can run at once.

## Scope
- `UnitMove` whose last step enters an enemy stack is an attack; moving through enemies is rejected.
- `BattleState` in `GameState.battles` with sides `[defender, attacker]`, site, kind, turn, active side; combat RNG stream keyed by battle ID.
- Engaged stacks: commands touching them are rejected with `engaged` until the battle ends.
- `combat.start` hook and event.

## Out of scope
- Cities, nodes and lairs as battle sites (T-063, T-072, T-088).

## Acceptance criteria
- [ ] AT-UNT-08 stack-vs-stack: moving into an enemy stack starts a battle; no battle without an attack command.
- [ ] Commands touching engaged units are rejected (test).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
