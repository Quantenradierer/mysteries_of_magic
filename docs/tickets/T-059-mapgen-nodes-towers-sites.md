# T-059: Map generator II: nodes, plane links, encounter sites
Status: ready
Epic: World and setup
Depends on: T-058, T-011b
Architecture: §9 Map
Requirements: WLD-11, WLD-16, WLD-19, WLD-24, WLD-25, WLD-26, WLD-32
Tests: AT-WLD-01, AT-WLD-13, AT-WLD-18 (mechanic forms)

## Goal
Place magic nodes, plane-linking towers and encounter sites according to data.

## Scope
- Content kind `site` (node, tower, lair kinds) with counts, power ranges per plane, aura size, spacing rules and type weights with rebalancing.
- Towers at the same coordinates on every plane as portal pairs; their tile becomes a configured terrain.
- Encounter records on non-ocean tiles at a minimum spacing.

## Acceptance criteria
- [ ] AT-WLD-01 mechanic: node counts and power ranges per plane match the data.
- [ ] AT-WLD-13 mechanic: towers at the same x/y on both planes, at least the configured distance from nodes.
- [ ] AT-WLD-18 mechanic: encounter record counts per kind match the data.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
