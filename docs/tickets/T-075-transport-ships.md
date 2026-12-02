# T-075: Transport ships and water movement
Status: ready
Epic: Units, heroes and items
Depends on: T-061
Architecture: §9 Map (movement profiles)
Requirements: UNT-09
Tests: AT-UNT-09

## Goal
Ships carry land units across water within a capacity.

## Scope
- Transport capacity from unit data; boarding by moving onto the ship's tile from adjacent land; unloading onto adjacent land; carried units share the ship's moves.
- Losing a ship loses non-swimming, non-flying passengers.

## Acceptance criteria
- [ ] AT-UNT-09 mechanic: a ship with capacity 2 carries 2 land units to another shore and unloads them; a third is refused.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
