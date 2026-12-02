# T-062: Magic nodes: power, melding, auras
Status: ready
Epic: World and setup
Depends on: T-059, T-035
Architecture: §5 Rules engine (stat `node.power`), §10 Tactical combat ("Node battles")
Requirements: WLD-11, WLD-12, WLD-13, WLD-14 (aura modifiers), WLD-15, SET-05
Tests: AT-WLD-08, AT-WLD-09, AT-WLD-10, AT-SET-06

## Goal
Nodes give power to the wizard who melds them; auras modify units of the node's realm.

## Scope
- Stat `node.power` with plane factor and the magic-strength setup factor.
- `Meld` order for units with a meld grant on a cleared node; rival-owned node: success chance from the melding unit's data (for example 25% against a stronger meld); drain effect hook for a node curse.
- Aura tiles: modifiers for creatures of the node's realm on every aura tile (overland and in battle).
- Node sites start guarded (guardians come in T-063).

## Acceptance criteria
- [ ] AT-SET-06: a power-6 node gives 3 / 6 / 9 under the three magic settings (data factors).
- [ ] AT-WLD-08 mechanic: the second plane's power range is the configured multiple.
- [ ] AT-WLD-09: meld ⇒ node owned, power added next turn.
- [ ] AT-WLD-10: 1,000 seeded rival melds ⇒ about 25% success against the stronger meld kind, otherwise always.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
