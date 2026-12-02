# T-051: Battles during simultaneous turns and human-vs-human combat
Status: ready
Epic: Multiplayer v1
Depends on: T-050
Architecture: §7 Turns and multiplayer ("Battles during simultaneous turns (LP-11)")
Requirements: LP-11
Tests: AT-MP-06

## Goal
Battles can run while others keep playing, under a policy chosen at setup.

## Scope
- Policies `pause-involved` and `between-turns` (declared attacks lock units; battles resolve before end-of-turn phases in seeded order); `defender-choice` is completed in T-093 once strategic combat exists.
- Engagement lock across all commands touching engaged stacks or cities.
- Human-vs-human tactical combat: alternate sides with a per-combat-turn timer; on timeout the side passes (combat AI takes over once T-094 lands).
- Timer credit for players in battle, capped.

## Acceptance criteria
- [ ] AT-MP-06: 3 humans, pause-involved; human 1 attacks human 2; both are in battle, human 3 keeps moving, commands touching engaged stacks are rejected.
- [ ] Between-turns scenario resolves two declared battles in seeded order.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
