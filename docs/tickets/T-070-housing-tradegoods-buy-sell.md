# T-070: Housing, trade goods, buying and selling
Status: ready
Epic: Economy and cities
Depends on: T-034, T-066
Architecture: §5 Rules engine
Requirements: CTY-11, CTY-13, CTY-15, ECO-04
Tests: AT-CTY-10, AT-CTY-12, AT-ECO-04

## Goal
Cities can work on special build items, rush-buy with gold and sell a building.

## Scope
- Special items Housing (growth bonus) and Trade Goods (production to gold) from data.
- `CityBuy` with the price stat: multiplier bands by invested share from data.
- `CitySell { city, building }`: one per city per turn, refund fraction from data (per-building override), dependants checked.

## Acceptance criteria
- [ ] AT-CTY-10: Housing raises growth; Trade Goods turns production into gold.
- [ ] AT-ECO-04: cost 100 with 0 / 30 / 60 invested ⇒ about 400 / 210 / 80.
- [ ] AT-CTY-12: first sale refunds one third (a walls-type building one sixth); second sale that turn refused.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
