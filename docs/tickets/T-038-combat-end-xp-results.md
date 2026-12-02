# T-038: mom-combat: battle end, write-back, experience and results
Status: ready
Epic: Vertical slice
Depends on: T-037
Architecture: §10 Tactical combat ("Resolution paths": one `combat.end` step)
Requirements: CMB-03 (side eliminated), CMB-05, CMB-18 (removal), CMB-19, CMB-26
Tests: AT-CMB-05, AT-CMB-18

## Goal
Battles end cleanly and write their consequences back to the overland state through one `combat.end` step.

## Scope
- End when a side has no units; `combat.end` hook; damage and deaths written back to map units; battle record removed.
- XP to surviving normal units of the winner: amount per enemy killed from data (2); summoned units get none.
- Results event: losses per side, XP gained, fame and loot fields (zero for now).

## Out of scope
- Flee, turn limit, undead, fame, items (T-092).

## Acceptance criteria
- [ ] AT-CMB-05: a won battle emits a results event listing losses, fame, gold and XP.
- [ ] AT-CMB-18: winning while killing 3 units gives each surviving normal unit +6 XP; a unit tagged `summoned` gets +0.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
