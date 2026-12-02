# World & encounters

Map generation, encounter sites, treasure and neutral spawns of v1.31, as reconstructed from the original program in [ReMoM](https://github.com/jbalcomb/ReMoM) (files [MAPGEN.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MAPGEN.c), [Lair.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Lair.c), [AIDATA.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AIDATA.c)) and the Let's Play mechanics notes ([Map generation](https://lparchive.org/Master-of-Magic/Update%2075/), [Outpost growth](https://lparchive.org/Master-of-Magic/Update%2076/)). d = difficulty index (Intro 0, Easy 1, Normal 2, Hard 3, Impossible 4); 1dN rolls 1 to N.

## World constants

| Item | Value | Source |
| --- | --- | --- |
| Plane size | 60 × 40 squares, wraps east–west | ReMoM MOX\_DEF.h; LP 75 |
| Land share | Small 15%, Medium 20%, Large 30% of squares | LP 75 |
| Rivers | 10 per plane | ReMoM (NUM\_RIVERS) |
| Major deserts / swamps | at most 8 each per plane | LP 75 |
| Tundra | only within 7 rows of the top or bottom edge | LP 75 |
| Nodes | 16 Arcanus (power 5–10), 14 Myrror (power 10–20); aura squares = power; ≥ 3 squares apart | ReMoM Generate\_Nodes |
| Node power per aura square | 0.5 / 1 / 1.5 for Weak / Normal / Powerful magic | LP 75 |
| Node type roll | Sorcery d25 vs Chaos d15 vs Nature d15 (highest wins); rebalance if Sorcery > 9 (Arcanus) or > 4 (Myrror) | ReMoM Set\_Node\_Type, Rebalance\_Node\_Types |
| Towers of Wizardry | 6, same x/y on both planes, ≥ 10 apart (relaxed by 1 every 50 failed tries), ≥ 4 from nodes; square turned to grassland | ReMoM Generate\_Towers |
| Encounter records | 12 tower + 30 node + 25 strong + 32 weak = 99 (102 slots, 3 unused) | ReMoM Generate\_Lairs |
| Wizard capitals | ≥ 10–15 squares apart, max size ≥ 8 (AI 7–8), 2–36 rows from edges | ReMoM Generate\_Home\_Cities; LP 75 |
| Neutral cities | up to 15 per plane, ≥ 5 from fortresses, ≥ 4 from cities, nodes, towers, lairs; not on shore | ReMoM Generate\_Neutral\_Cities |
| Limits | 100 cities, 1,000 units, 6 hero slots per wizard, 9 units per stack | ReMoM MOX\_DEF.h |

## Terrain specials

About 1 in 17 eligible squares on Arcanus and 1 in 10 on Myrror get a special; grassland and tundra are skipped except for rare grassland coal (Arcanus) or gold (Myrror).

| Terrain | Arcanus | Myrror |
| --- | --- | --- |
| Desert | Gems 2/3, Quork 1/3 | Gems 1/5, Quork 3/5, Crysx 1/5 |
| Hills | Iron 6/18, Coal 3/18, Silver 4/18, Gold 4/18, Mithril 1/18 | Iron, Coal, Silver, Adamantium 1/10 each, Gold 4/10, Mithril 2/10 |
| Mountains | Iron 4/18, Coal 5/18, Silver 3/18, Gold 3/18, Mithril 3/18 | Iron, Coal, Silver 1/10 each, Gold 2/10, Adamantium 2/10, Mithril 3/10 |
| Forest | Wild game | Wild game |
| Swamp | Nightshade | Nightshade |

Source: [LP 75](https://lparchive.org/Master-of-Magic/Update%2075/).

## Neutral cities

| Rule | Value |
| --- | --- |
| Race | 75% the landmass's random race, else a random race of the plane (High Elves only on forest, else High Men) |
| Starting population | 1 + (d + 1) / 3 + 1d4; on Hard and Impossible 1 in 5 cities get (d + 1) / 3 + 1d10 instead (code; LP 75 gives 1 lower for the 1d4 case) |
| Starting buildings (cumulative) | pop 2 Barracks, 3 Smithy, 4 Builders' Hall, 5 Armory, 7 Granary, 8 Stables, 10 City Walls, 12 Fighters' Guild, 13 Armorers' Guild, 14 Shrine; race bans and missing prerequisites removed |
| Garrison | population / 4 of the best melee unit + population / 4 of the best ranged unit (melee again if none) |
| Growth | half rate; stops at population 2 × (d + 1), never above 8 (code; LP 75 says initial + 2 × (d + 1)) |
| Garrison cap | population (+2 Granary, +2 Farmers' Market); cheapest unit disbanded each turn while over |
| Production | units only (auto-build) |

## Outposts

| Rule | Value |
| --- | --- |
| Start | 3 of 10 houses (ReMoM Create\_Outpost; LP 76; manual implies 1) |
| Growth roll | each turn chance = max population % + minerals (Iron, Silver +5; other +10; 1.31 bug: the term reads one wrong catchment square, chosen by the outpost's city number, once per catchment square; Wild Game gives nothing; ReMoM All\_Outpost\_Population\_Growth) + Stream of Life +10 + Gaia's Blessing +20 + race (Barbarian, Halfling +15; High Men, Lizardmen, Nomads, Orcs +10; Dwarves +7; Gnolls, High Elves, Klackons, Beastmen, Draconians +5; Trolls +3; Dark Elves +2); success adds 1d3 houses |
| Shrink roll | 5% + Chaos Rift 10, Famine 10, Pestilence 10, Evil Presence 5; failure removes 1d2 houses |
| Result | 0 houses: outpost gone; 10 houses: city of population 1 |
| All outposts (1.31 bug: the human's too) | growth × the difficulty outpost multiplier (Easy 100% … Impossible 400%) |

## Encounter budgets and guardians

| Site | Count | Base budget | Guardian realm |
| --- | --- | --- | --- |
| Tower of Wizardry | 6 × 2 planes (same guards) | 650 + 50 × 1d11 (700–1,200) | Death 2/6, Chaos, Life, Nature, Sorcery 1/6 each |
| Node | 30 | power² × (4 + 1d11) × (Magic + 1) / 2 | Node realm |
| Strong lair | 25 | Arcanus 50 + 50 × 1d29; Myrror 100 + 100 × 1d24 | By type (below) |
| Weak lair | 32 | Arcanus 10 × 1d10; Myrror 10 × 1d20 | By type (below) |
| Lair type (d7) | Mysterious Cave, Dungeon, Ancient Temple, Abandoned Keep, Monster Lair, Ancient Ruins, Fallen Temple | — | Temples, ruins: Death 3/4, Life 1/4; others: Nature (bug) |

Every budget is then × (d + 1) / 4. Main guardian: most expensive creature of the realm with cost < budget / 1d4, count = budget / cost (−1 half the time if > 1, max 8). Second guardian: most expensive different creature with cost < remaining / 1d(10 − count), count = remaining / cost, total ≤ 9.

## Treasure

Treasure value = main guardians' total cost + half the second group's, × 4 / (d + 1) unless Impossible, × (49 + 1d76)% on Arcanus or (74 + 1d100)% on Myrror, minimum 50. Towers first buy a spell of rarity 1d4. Then draws repeat while value ≥ 50:

| d15 | Reward | Needs | Value used | Limit |
| --- | --- | --- | --- | --- |
| 1–2 | Gold 10–200 (10 × 1d20, capped by value) | — | 200 | none |
| 3–4 | Mana 10–200 | — | 200 | none |
| 5–9 | Magic item worth 400–3,000 | value ≥ 300 | item value | 3 items |
| 10 | Prisoner hero | value ≥ 400 | 1,000 | 1 |
| 11–13 | Spell of rarity r = 1d4 | value ≥ r² × 50 | r² × 50 | rarity sum 4 |
| 14–15 | Spellbook or retort: 2 if value ≥ 3,000 (1 in 4) or ≥ 2,000, else 1 if ≥ 1,000 | as stated | 3,000 | 2 |

A book-or-retort reward replaces all gold, mana, items and prisoners of the site; it is a book of the site's realm 75% of the time (not across Life/Death) or a random unowned retort 25% (not Myrran); if neither is possible the wizard gets an item or +1,000 mana. Sources: ReMoM Create\_Lair, Lair\_Generate\_Treasure, EZ\_SpecialTreasure. 1.31 bugs (WLD-44): the item row's value is passed as the item kind with no cost cap, so any prefab the wizard's books allow can drop; items won by an AI are never handed over; Infernal Power, Divine Power and Famous skip the book check and +10 fame.

## Raiders and rampaging monsters

| Parameter | Raiders | Rampaging monsters |
| --- | --- | --- |
| Accumulator gain per turn | 1d(d + 1) | 1d(d + 1); +15 when a raider attempt fails |
| Trigger | ≥ 30 | ≥ 50 − 5d, and turn ≥ 50 |
| Source | Neutral city with garrison and free adjacent square, sharing a landmass with a wizard's city | Intact lair not guarded by Life creatures, sharing a landmass with a wizard's city; human's plane preferred |
| Size | garrison × d / 6 (× 2/3 near an AI fortress; × 1/2 on Myrror before turn 200; min 1) | budget (1d(d + 1) + 1d(d + 1)) × turn / 5, halved near an AI fortress |
| Units | copies of garrison unit types (no ships or settlers; 1.31 bug: no Barbarian Spearmen or Swordsmen) | creatures of the lair's realm (Death if normal-unit guards) |
| Experience | Recruit ≤ turn 40, Regular ≤ 120, Veteran ≤ 250, Elite later | none |
| Side effect | 1 garrison unit removed per 3 raiders | — |

Source: ReMoM [AIDATA.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AIDATA.c) Make\_Raiders, Make\_Monsters.
