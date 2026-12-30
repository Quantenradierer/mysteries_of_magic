# test-content

Neutral test data mod. Every ID and value here is invented for tests and the vertical slice
(docs/tickets/README.md, Content rule). Nothing is copied from the spec's reference tabs.
It loads through the public loader like any other mod (`crates/mysteries-modhost/tests/test_content_mod.rs`).

| Record | ID | What it is for |
| --- | --- | --- |
| race | `test:race/plainsfolk` | The race units name, hire cost tests use it. Its `growth` (2) is the city growth bonus. |
| race | `test:race/hillfolk` | Its `production` (3) is the production per worker (T-033). |
| unit | `test:unit/spearman` | Cheap melee unit for hire, upkeep and combat-order tests. Its `combat` block (melee 1) is its battle profile (T-047a, AT-NFR-02). |
| unit | `test:unit/swordsman` | Costlier melee unit for comparing two units of one race. |
| building | `test:building/barracks` | Prerequisite-free building with a site condition (`site.level > 1 and site.ready`). |
| building | `test:building/granary` | Prerequisite-free building, the prerequisite for the market. Its `growth` (2) is a city growth bonus. |
| building | `test:building/market` | Requires the granary; condition `site.level >= 2`. Exercises prerequisite chains. Its `goldPct` (50) is the tax bonus (T-033). |
| building | `test:building/sawmill` | Its `productionPct` (25) is the production bonus (T-033). |
| building | `test:building/miners-guild` | Its `specialPct` (50) scales special gold (T-067). Cost 6, no prerequisite. |
| building | `test:building/housing` | Its `growth` (3) is a city growth bonus; a plain building (T-070). |
| building | `test:building/trade-goods` | A special item (`tradeGoods`): never in the building list, turns production into gold (T-070). |
| building | `test:building/city-walls` | Cost 12; `sellDivisor` 6, so it sells for a sixth of its cost (T-070). |
| aiProfile | `test:aiProfile/economy` | The AI economy planner's data (T-099): base weights, building categories, two objectives (`settler-lean` builder +10, `building-lean`) and the settle rules; the `combat` weights of the AI's spell scoring (T-094a1, CMB-29); the `magic` priority lists and `initiative` numbers (T-101, T-101a; the test spells are all category `test`, so tests patch categories in). |
| special | `test:special/gems` | Gives 5 gold to its city (T-067). Layer code 1. |
| special | `test:special/wild-game` | Adds 2 to the maximum size of its city, 1 when shared (T-067). Layer code 2. |
| terrain | `test:terrain/plain` | Move cost 1; food 1.5 (`foodTenths` 15). |
| terrain | `test:terrain/forest` | Move cost 2; the test forester profile pays 1 (`moveCosts`); food 0.5 (`foodTenths` 5). |
| terrain | `test:terrain/mountain` | Move cost 3. |
| terrain | `test:terrain/ocean` | Move cost 0. Placeholder: means "no land movement". Sea rules come with their own ticket. |
| difficulty | `test:difficulty/intro`, `easy`, `normal` | Indices 0–2 with starting gold; `easy` and up allow custom wizards (T-057, `customWizardMinIndex` 1). |
| realm | `test:realm/alpha`, `beta`, `gamma`, `delta`, `epsilon` | Five book realms (SET-09, T-057). `alpha` and `beta` are an exclusive pair. |
| wizardTrait | `test:wizardTrait/ascendant`, `dominion`, `mender`, `voyager`, `ward` | Picks 1–3 (SET-08). `ascendant` needs four books in one realm and adds 10 skill; `dominion` needs four `beta` books; `voyager` is the race gate. |
| race | `test:race/deepfolk` | Offered only with `voyager` (`availability`, SET-13, T-057). |
| ruleConstants | `test:ruleConstants/wizard` | Wizard creation numbers: 11 picks, 6 wizardTraits, names of 10 characters, 14 portraits, 2 skill per book (T-057). |
| turnPipeline | `test:turnPipeline/core` | The base end-of-turn phases (`test:phase/noop`, `test:phase/counter`), in order. Loaded into `mysteries-session` by the pipeline tests. |
| ruleConstants | `test:ruleConstants/core` | Named integers the slice reads: `startingCapital`, `maxSiteLevel`, `researchStep`, `calendarStartYear` (the year of turn 1), `maxStackSize`, `maxHeroes` (the hero limit, 6), `unitVision` (sight radius) and `unitMovePoints` (half points per turn); the city constants `farmerFood`, `citizenFood`, `unitFood`, `maxCitySize`, `growthScale`, `growthRoomDivisor` (T-032, design); the economy constants `workerProduction`, `farmerProductionTenths` and `defaultTaxHalfGold` (T-033, design); and the trade and sale constants `tradeGoodsGoldPct` (50), `buyEmptyMultiplier` / `buyLowMultiplier` / `buyHighMultiplier` (4, 3, 2), `buyHighShareNum` / `buyHighShareDen` (1 / 3), `sellDivisor` (3) and `sellMinimum` (1) (T-070, design, design); and `xpPerKill` (experience per enemy unit killed in battle, 2; T-038, design), `xpHeroCap` (hero XP cap in battle, 1000; T-171, design), `combatTurnLimit` (the combat turn after which a battle ends in a defender win, 50; T-092), `fameKills` (4), `fameLoserAbove` (20) and `fameExpensiveCost` (600), the battle fame constants (T-092a1), and `fleeLossNormal` (50), `fleeLossHero` (25) and `fleeProtectedUpTo` (1) for fleeing units (T-092b), the strategic combat formula's `strategic*` constants (hit scale, defence bands, strength table, rounds, threshold, AI bonus; T-093b, CMB-30, design), `growthThreshold` (growth points in tenths a city needs for one citizen) and `catchmentHalfFood` (a placeholder until the map reads catchments, T-067) for the city phases (T-034, design, design); and the neutral city growth constants `neutralGrowthDivisor` (2), `neutralGrowthPerLevel` (2) and `neutralGrowthMax` (8) (T-064a1, design). |

Every record carries `"provenance": {"source": "test"}`. The loader test checks this on all 33 records.
The ID kind segment must match the record kind (`test:unit/…` for `unit`, and so on).

Names and descriptions (T-042b): every record carries `nameKey` and `descKey`, and both resolve in `packages/i18n/en.json`. The key is the ID with `:` read as `/` and camelCase segments in kebab case (`test:turnPipeline/core` gives `test/turn-pipeline/core`); the description key adds `/desc`. The loader test `every_record_names_its_catalogue_keys` checks this.
