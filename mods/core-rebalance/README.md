# Core Rebalance

Data mod applying *Core Rebalance* rebalance changes on top of `core-content`:
- **Wizard customization**:
  - `12` starting wizard picks (`wizardPicks: 12`), `baseSkill: 10`, `skillPerBook: 1`.
  - Life and Death realms are no longer mutually exclusive.
  - All wizardTrait book prerequisites removed (including Mana Well); Sacred Boon, Dark Pact, and Renowned cost `1` pick; Lunarias costs `2` picks.
- **Units & pacing**:
  - Trireme moves `3`; Warship costs `140` (Galley `3`, Warship `4`, Settlers `1` except Reptilians `2`, matching Core Rebalance).
  - Cavalry move `3` (closest integer to Core Rebalance's `2.5`).
  - Bowmen (`strength: 2`), Longbowmen (`strength: 4`), Horsebowmen (`strength: 3`), Shamans (`strength: 3`), and Magicians (`strength: 6`) have buffed ranged attacks; Golem (`cost: 180`, `melee: 14`, `defence: 7`), Shadowblades (`melee: 5`), Berserkers (`cost: 100`), Nightmares (`cost: 200`, `ranged: 8`), Warlocks (`cost: 160`, `ranged: 9`), Ember Wyverns (`melee: 10`), Air Ship (`ranged: 15`), Mortar (`cost: 100`, `ranged: 15`, `defence: 5`), Dire Riders (`cost: 80`), Slingers (`ranged: 4`, `defence: 1`), Starwardens (`defence: 6`), Pegasai (`melee: 4`), Paladins (`cost: 240`), Javelineers (`cost: 75`, `melee: 5`), War Trolls (`cost: 150`), War Mammoths (`cost: 180`, `melee: 12`), Storm Drake (`melee: 28`, `hits: 30`), and Gabriel (`defence: 8`) are rebalanced.
- **Buildings & economy**:
  - Core Rebalance building costs, upkeeps, research/power outputs, and flattened prerequisites (Builders' Hall `20`/`0`, Barracks upkeep `0`, City Walls `75`/`1`, Stables `60`, Shipwrights' Guild `50`, Maritime Guild `370`/`5`, Sawmill `68`/`4`, Foresters' Guild `130`/`1`, Miners' Guild `120`/`2`, Mechanicians' Guild `200`/`3`, Granary `80`/`2`, Marketplace `80`/`0`, Bank `200`/`2`, Merchants' Guild `400`/`3`, Library `research: 6`, Sages' Guild `300`/`4`/`research: 12`, University `120`/`research: 6`, Alchemists' Guild `100` req Library, Wizards' Guild `600`/`research: 3`/`power: 10`, Shrine `120`/`power: 2`, Parthenon `200`/`2`, Cathedral `400`/`2`, Oracle `300`/`3` req Builders' Hall + Temple, Fighters' Guild `330`/`4`, Armorers' Guild `400`/`6`, War College `450`/`2` req Barracks, Beastkeepers' Guild `240`/`3`, Fantastic Stable `500`/`5`).
  - Core Rebalance economy constants: flat `2x` rush-buy multiplier (`buyEmptyMultiplier`/`buyLowMultiplier`/`buyHighMultiplier: 2`), `mechanicianProductionPct: 35`, `coalUnitCostPct: -20`, `ironUnitCostPct: -10`, `growthFarmersMarketPct: 50`, `granaryPopulation: 5`, and `timeStopManaPerTurn: 30`.
- **Spells**:
  - Core Rebalance casting, upkeep, and research costs across Arcane, Chaos, Death, Life, Nature, and Sorcery.
