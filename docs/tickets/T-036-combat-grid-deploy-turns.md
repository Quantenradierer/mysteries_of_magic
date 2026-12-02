# T-036: mom-combat: battlefield grid, deployment, movement and turn order
Status: ready
Epic: Vertical slice
Depends on: T-035
Architecture: §10 Tactical combat (`BattleState`, `BattleField`, "Pluggable parts")
Requirements: CMB-01, CMB-06 (move, wait, done), CMB-20 (grid size from data)
Tests: AT-CMB-01 (no walls)

## Goal
A tactical battle sub-simulation with its own commands on a grid built from the contested tile.

## Scope
- New crate `crates/mom-combat` (`CLAUDE.md`).
- `BattleField` sized from `ruleConstants` (default 21 × 22), terrain from the contested tile's terrain; simple deployment: rows of slots per side, melee first.
- `BattleAct { battle, act }` with `Move`, `Wait`, `Done`; combat movement points in half points; alternating sides, defender first; combat turn counter.

## Out of scope
- City walls and structures (T-088), full deployment rules (T-088).

## Acceptance criteria
- [ ] AT-CMB-01 without walls: grid has the configured size and the tile's terrain.
- [ ] Moving an enemy's combatant or acting out of turn is rejected.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
