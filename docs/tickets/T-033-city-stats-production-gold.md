# T-033: City stats II: production and tax income with explain
Status: ready
Epic: Vertical slice
Depends on: T-032
Architecture: §5 Rules engine ("Stats")
Requirements: CTY-10, ECO-01 (taxes, buildings)
Tests: AT-CTY-09, AT-ECO-01 (mechanic form)

## Goal
City production and gold as stats, ready for the build queue and the gold phase.

## Scope
- Stats `city.production`, `city.gold.tax`, `city.gold.total`; tax rate per wizard (default from data); per-race production per worker; farmer production share; building percentage modifiers.
- Add test records as needed (`test:race/hillfolk` with 3 production per worker, `test:building/sawmill` +25%).

## Out of scope
- Trade, specials, rush buy, unrest (T-065, T-067, T-070).

## Acceptance criteria
- [ ] AT-CTY-09 mechanic: 3 workers at 3 production with +25% ⇒ 9 × 1.25 plus the farmer share, with explicit rounding from the stat definition.
- [ ] AT-ECO-01 mechanic: population 6, no rebels, tax 1, market +50% ⇒ 9 gold plus other sources.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
