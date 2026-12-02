# T-078: Item vault, anvil, overflow decision, item rewards
Status: ready
Epic: Units, heroes and items
Depends on: T-077, T-063
Architecture: §2 Game state model, §3 Commands and events (decisions)
Requirements: ITM-04, ITM-05, HER-06 (items to winner)
Tests: AT-ITM-04, AT-ITM-05, AT-HER-07

## Goal
Spare items live in a small vault; items come from sites and fallen heroes; an anvil turns items into mana.

## Scope
- Vault capacity from data; equip/swap commands; an item arriving at a full vault opens a decision (equip or discard).
- `ItemBreak` (anvil) returns a fraction of `value` from data.
- Item rewards from sites (treasure hook) and from heroes killed in battle (to the winner; destroyed if the death effect says so).

## Acceptance criteria
- [ ] AT-ITM-04: a site's item reward goes to the vault or is equipped.
- [ ] AT-ITM-05: with a full vault a fifth item forces the decision; anvil returns 50% of value as mana.
- [ ] AT-HER-07: items of a hero killed in battle go to the winner; a hero killed by a destroying effect leaves none.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
