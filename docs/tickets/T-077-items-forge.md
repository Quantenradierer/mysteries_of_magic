# T-077: Items: slots, powers and the forge
Status: ready
Epic: Units, heroes and items
Depends on: T-076
Architecture: §2 Game state model (items: `value` and `paid`)
Requirements: ITM-01, ITM-02, ITM-03
Tests: AT-ITM-01, AT-ITM-02, AT-ITM-03 (mechanic forms)

## Goal
Items give heroes stats and powers; wizards design items at a forge with costs from data.

## Scope
- Content kinds `itemType` (slot kind, base cost), `itemPower` (cost, realm and book requirement, effects).
- Hero slots by hero class from data.
- `ItemCreate { design }` behind a forge grant with cost limit and power count limit; `value` vs `paid` (cost reductions lower `paid` only); retort reductions as a `pct` group.
- Items as effect providers for their holder.

## Acceptance criteria
- [ ] AT-ITM-01 mechanic: two hero classes get their configured slot kinds.
- [ ] AT-ITM-02 mechanic: cost = (base + bonus costs + power costs) × (1 − reductions).
- [ ] AT-ITM-03 mechanic: a limited forge offers only powers under its cost limit, at most the max power count.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
