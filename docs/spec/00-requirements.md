# Master of Magic – Functional Requirements Specification

Dec 1, 2026 · @Bernd Schmidt

## 1. Introduction

This spec lists every player-facing function of Master of Magic (Simtex / MicroProse, MS-DOS, 1994; patch 1.31 behaviour), written as testable requirements for a faithful remake or clone.

**Game summary.** A single-player, turn-based fantasy 4X game. The player is a wizard competing with up to four AI wizards to dominate two linked worlds, Arcanus and Myrror, through cities, armies, heroes and spells. The game ends when one wizard remains or one casts the Spell of Mastery.

**Scope.** In scope: setup, world, economy, cities, units, heroes, items, magic, tactical combat, diplomacy, AI, events, victory, UI and persistence. Out of scope: the 2022 remake's added content, mods (Caster of Magic, Insecticide), and multiplayer (the original has none).

**Later planned.** Better UI, multiplayer (including simultaneous turns), quality of life, larger maps and new content are planned for later, as mods on top of the classic game: Later planned

**Conventions.**

- IDs use the form `AREA-nn` (e.g. `CITY-04`). "The game shall" marks a mandatory requirement.
- Decision: original v1.31 values (final official patch, March 1995) — not unofficial patches 1.40–1.52, Caster of Magic or the 2022 remake. Where the 1994 manual (written for 1.0) differs from 1.31, the 1.31 value is used and the difference noted. A remake may tune numbers but must keep the rule.
- Priority: **M** = must (core loop), **S** = should (full fidelity).

**Reference data.** Requirements cite four data tabs, which are part of the spec: Spell reference (all 214 spells, spell ranks) · Units & races (14 races, unit and creature stats, experience, abilities) · Heroes & items (35 heroes, item types and powers) · Buildings & formulas (buildings, tax and racial unrest, formulas).

**More reference data.** World & encounters (map generation, encounters, treasure, raiders) · AI & diplomacy (personalities, diplomacy points, difficulty) · Combat details (battlefield, rolls, rewards, AI) · UI inventory (screens, dialogs, animations) · Acceptance tests (196 tests covering every M requirement and the version 1 multiplayer scope) · Traceability (requirement → tab → source → tests).

## 2. Game setup

A new game is defined by four world options, then a wizard (11 picks of books and retorts), starting spells, a race and a banner.

### 2.1 Main menu

- **SET-01 (M)** The main menu shall offer Continue (last game), Load Game, New Game, Hall of Fame and Quit to DOS (hotkeys C, L, N, H, Q; Continue and Load Game are hidden when no such save exists; confirmed in the 1.31 code).

### 2.2 New game options

| ID | Option | Values | Effect |
| --- | --- | --- | --- |
| SET-02 | Difficulty | Intro, Easy, Normal, Hard, Impossible | Starting gold 125 / 100 / 75 / 50 / 25 (Intro → Impossible); higher levels make AI wizards more aggressive and less tolerant and give them advantages (extra picks: 13 on Hard, 15 on Impossible; faster outpost growth) |
| SET-03 | Opponents | 1–4 AI wizards | Number of rival wizards placed |
| SET-04 | Land size | Small, Medium, Large | Landmass vs ocean ratio; small = many islands, later contact |
| SET-05 | Magic | Weak, Normal, Powerful | Node power ×0.5 / ×1 / ×1.5 |

- **SET-06 (M)** Custom wizards shall be available at Easy difficulty and above; Intro allows premade wizards only (ReMoM Newgame\_Screen\_1).

### 2.3 Wizard creation

- **SET-07 (M)** The player shall pick a premade wizard or build a custom one (portrait from 14, name up to 10 characters).
- **SET-08 (M)** A custom wizard shall have exactly 11 picks to spend on spellbooks (1 pick each) and retorts (1–3 picks each), at most 6 retorts (ReMoM Newgame\_Screen\_4; 1.31 bug: the Myrran error message says 2 picks).
- **SET-09 (M)** Spellbooks come in five realms: Life, Death, Chaos, Nature, Sorcery. A wizard shall not hold both Life and Death books.
- **SET-10 (M)** Book count per realm shall set how many spells of each rarity the wizard can ever learn in that realm and its research/casting bonus (more books = more and rarer spells, faster research).
- **SET-11 (M)** With n ≥ 2 books in a realm, the player shall choose n − 1 starting common spells of that realm; with 11 books all 10 commons are known and the player also picks 2 uncommon and 1 rare. Starting spells are never very rare; the Spell Ranks table only sets what can be researched (ReMoM m\_select\_count\_common / uncommon / rare).
- **SET-12 (M)** Retorts with prerequisites shall be greyed out until their book requirements are met.
- **SET-16 (M)** Starting casting skill shall be 2 per spellbook (+10 with Archmage).

#### Retorts (18)

| Retort | Picks | Requires | Effect |
| --- | --- | --- | --- |
| Alchemy | 1 | — | Gold↔mana conversion 1:1 instead of 2:1; city-built units get magic weapons |
| Archmage | 1 | 4 books in one realm | Casting skill +10 at start; power invested in skill counts ×1.5; own enchantments count double against dispels |
| Artificer | 1 | — | Item creation cost −50%; starts with Enchant Item and Create Artifact |
| Channeler | 2 | — | Combat spells ignore the distance multiplier (max ×1); mana upkeep of enchantments and summoned units −50% |
| Charismatic | 1 | — | Hero, mercenary and merchant prices −50%; better diplomacy |
| Conjurer | 1 | — | Summoning spells researched 25% faster and cast 25% cheaper; summoned-creature upkeep −25% (rounded up); not Summon Hero/Champion |
| Divine Power | 2 | 4 Life books | Religious buildings give +50% power and unrest reduction |
| Infernal Power | 2 | 4 Death books | As Divine Power, for Death wizards |
| Famous | 2 | — | Starts with 10 Fame; hero, mercenary and merchant offers twice as likely (each capped at 10% per turn) |
| Mana Focusing | 1 | 4 books in one realm | Mana from power +25% |
| Myrran | 3 | — | Starts on Myrror; Myrran races selectable; the +5 power comes from the fortress standing on Myrror, not from the retort itself (ReMoM CITYCALC.c; the 1.0 manual said doubled) |
| Node Mastery | 1 | 1 Chaos, Nature and Sorcery book | Node power ×2; immune to node dispel in combat |
| Runemaster | 1 | 2 books in 3 realms | Arcane research +25%, casting −25%; dispels 2× stronger |
| Sage Master | 1 | 1 book in each of 2 realms | Research +25% |
| Warlord | 2 | — | All units +1 experience level (Ultra-Elite possible) |
| Chaos Mastery | 1 | 4 Chaos books | Chaos research +15%, casting −15%, 2× harder to dispel, Chaos nodes ×2 |
| Nature Mastery | 1 | 4 Nature books | Same for Nature |
| Sorcery Mastery | 1 | 4 Sorcery books | Same for Sorcery |

Retort data per [StrategyWiki](https://strategywiki.org/wiki/Master_of_Magic/Abilities), checked against the Fandom wiki retort pages and the 1994 manual. The manual's older 1.0 values differ (Famous and Myrran 2 picks, Artificer −33%); the 1.31 values are shown.

#### Premade wizards (14)

Ariel (Life, Charismatic) · Freya (Nature, Nature Mastery) · Horus (Life/Sorcery, Archmage) · Jafar (Sorcery, Alchemy) · Kali (Death/Sorcery, Artificer) · Lo Pan (Chaos/Sorcery, Channeler) · Merlin (Life/Nature, Sage Master) · Oberic (Chaos/Nature, Mana Focusing) · Raven (Nature/Sorcery, none) · Rjak (Death, Infernal Power) · Sharee (Chaos/Death, Conjurer) · Sss'ra (Chaos/Life, Myrran) · Tauron (Chaos, Chaos Mastery) · Tlaloc (Nature/Death, Warlord).

### 2.4 Race and banner

- **SET-13 (M)** The player shall choose a starting race: 9 Arcanus races (Barbarians, Gnolls, Halflings, High Elves, High Men, Klackons, Lizardmen, Nomads, Orcs) always; 5 Myrror races (Beastmen, Dark Elves, Draconians, Dwarves, Trolls) only with Myrran.
- **SET-14 (M)** The player shall choose a banner colour (Blue, Green, Purple, Red, Yellow); AI wizards take the remaining colours.
- **SET-15 (M)** The game shall then generate both planes, place the player's capital with Wizard's Fortress, and grant each capital one Spearmen and one Swordsmen of its race (Dwarves: two Swordsmen; no Settlers) and starting gold: (5 − difficulty) × 25 for the human, a flat 150 for every AI wizard (ReMoM INITGAME.c, MAPGEN.c; Fandom Swordsmen page).

## 3. World and map

The world is two same-sized, tile-based planes (Arcanus and Myrror, 60 × 40 tiles each in the original), linked by Towers of Wizardry and planar magic.

### 3.1 Planes and map

- **WLD-01 (M)** The game shall generate two planes per game; Myrror shall be richer (more minerals, stronger lairs, Myrran races).
- **WLD-02 (M)** The map shall wrap east–west and not north–south (polar tundra rows).
- **WLD-03 (M)** The player shall toggle the view between planes with a Plane button; units exist on exactly one plane and cross via cleared Towers of Wizardry, Plane Shift, Planar Travel, Astral Gate or Earth Gate, unless Planar Seal is active.
- **WLD-04 (M)** Fog of war: unexplored tiles shall be black; explored tiles keep their last-seen terrain; only units, cities and spells give current vision (scouting range per unit/building).
- **WLD-05 (S)** A minimap and the Surveyor/Cartographer advisors shall show explored territory.

### 3.2 Terrain

| Terrain | Movement cost | Notes |
| --- | --- | --- |
| Grassland, Plains | 1 | 1.5 food; best farmland |
| Forest | 2 | 0.5 food; needed for Sawmill and Forester's Guild; Nature nodes |
| Hills | 2 | 0.5 food; may hold iron, silver, gold, mithril |
| Mountains | 3 | 0 food; may hold iron, silver, gold, gems, mithril, adamantium (Myrror) |
| Desert | 1 | 0 food; quork, crysx (Myrror); manual says 2 MP, 1.31 uses 1 |
| Swamp | 3 | 0 food (manual says 0.5); may hold nightshade |
| Tundra | 2 | 0 food |
| River | 2 | 2 food; +20% gold for a city on it (+30% if also by the shore; a shore city alone +10%; ReMoM Square\_Gold\_Bonus) |
| Shore / Ocean | Ships, swimmers, flyers only | Shore 0.5 food, ocean 0; water access allows Shipwrights' Guild |
| Volcano | — | Created by Raise Volcano (and Armageddon); +1 power per turn to the wizard who raised it; 2% chance per turn to cool into mountains (ReMoM Cool\_Off\_Volcanoes, Volcano\_Counts, CITYCALC.c). A new volcano was meant to get a mineral 40% of the time, but 1.31 masks the mineral off, so it never gets one (bug, ReMoM Generate\_Ore) |

- **WLD-06 (M)** Each terrain type shall define food, production modifier, movement cost (production per catchment square: mountains and Chaos nodes +5%, hills, deserts, forests and Nature nodes +3%, forests +6% with Gaia's Blessing, half on shared squares; ReMoM Square\_Production\_Bonus) and allowed movement types (walking, forester, mountaineer, swimming, sailing, flying, non-corporeal).
- **WLD-07 (M)** Roads shall reduce movement to 1/2; enchanted roads (on Myrror, or via Enchant Road) cost 0.
- **WLD-08 (S)** Terrain shall be alterable by spells (Change Terrain, Transmute, Raise Volcano, Corruption, Gaia's Blessing, Wall of Stone etc.) and by Engineers (roads) and Settlers/Magic Spirits (indirectly). 1.31 bug: a square whose terrain type changes in play keeps its old movement costs for the rest of the game, because only road building and city removal rewrite the movement-cost maps; a razed city's square costs 1 MP on land whatever its terrain (ReMoM WZD\_o143.c Set\_Terrain\_Type\_\*, CITYCALC.c City\_Remove\_Road).

### 3.3 Mineral and special resources

- **WLD-09 (M)** Tiles may hold specials that boost the city whose catchment contains them: Iron ore (unit cost −5%), Coal (−10%), Silver (+2 gold), Gold (+3), Gems (+5), Mithril (+1 power, mithril weapons), Adamantium (+2 power, adamantium weapons, Myrror only), Quork (+3 power), Crysx (+5 power, Myrror only), Nightshade (auto-dispels curses on the city with a Shrine, Sages' or Animists' Guild), Wild game (+2 food).
- **WLD-10 (M)** A special's bonus shall apply to the city whose catchment holds it; a Miners' Guild raises mineral gold and power by 50% but doubles the iron / coal cut (1.31 bug); Dwarf cities double all mineral bonuses; a special on a square shared with another city counts half; the unit-cost cut is floored at 50% and does not apply to ships, Purify units or Fireball / Doom Bolt casters (ReMoM Square\_Unit\_Cost\_Reduction, City\_Current\_Product\_Cost); mithril and adamantium weapons need an Alchemists' Guild in that city.

### 3.4 Nodes

- **WLD-11 (M)** Three node types shall exist: Sorcery (lake, blue), Nature (forest, green), Chaos (volcano, red). Each has an aura of tiles and a power value; Myrror nodes give twice the Arcanus output and the Magic setting scales power ×0.5 / ×1 / ×1.5.
- **WLD-12 (M)** Nodes start guarded by monsters; once guards are defeated, the player shall be able to send a Magic Spirit or Guardian Spirit to meld with it and gain its power each turn.
- **WLD-13 (M)** A rival can take a node by defeating its defenders and melding a spirit onto it; melding onto another wizard's node always succeeds unless that node was melded by a Guardian Spirit, in which case it succeeds 25% of the time (and the guardian status is lost) or the spirit dies (ReMoM UNITSTK.c). A warped node cannot be melded until Warp Node is removed.
- **WLD-14 (S)** Inside a node's aura, creatures of the node's realm shall get +2 melee, +2 ranged (if they have a ranged attack), +2 defence and +2 resistance (1.31 code; the manual's +1 is wrong; ReMoM Combat\_Node\_Type in Combat.c, Battle\_Unit\_Special\_Stats in COMBINIT.c). Only in a battle on the node square itself shall combat spells of other realms be countered as if by a 50-point dispel (fizzle chance = 50 / (spell cost + 50), before retort modifiers); a fizzled spell still costs its mana, charged at the uncut base cost (1.31 bug); Node Mastery makes the wizard immune (ReMoM CMBMAGIC.c, call to Combat\_Spell\_Dispel\_Attempt). Other aura squares give only the stat bonus.
- **WLD-15 (S)** Warp Node spell shall turn a node's output into a drain on its owner: no power from it and −5 power per turn (ReMoM Players\_Update\_Magic\_Power).

### 3.5 Encounter sites

- **WLD-16 (M)** The map shall contain neutral sites guarded by monsters: Caves/Lairs, Ruins, Ancient Temples, Fallen Temples, Abandoned Keeps, Monster lairs and Plane Towers.
- **WLD-17 (M)** Entering a site shall show a warning describing the guardians (sometimes vague) and ask to confirm attack.
- **WLD-18 (M)** Clearing a site the first time shall grant random treasure whose value scales with its guardians: gold, mana, magic items, a prisoner hero, a spell (common to very rare), or rarely a spellbook or retort; a Tower of Wizardry always yields a spell.
- **WLD-19 (M)** Six Towers of Wizardry shall exist at the same coordinates on both planes; once cleared, any unit may move between planes through them.

### 3.6 Neutral cities and raiders

- **WLD-20 (M)** Neutral cities of various races shall be placed at start and can be conquered.
- **WLD-21 (S)** Neutral cities and lairs shall periodically spawn raiding parties/rampaging monsters that attack nearby player cities, scaling with turn count and difficulty; raiders capture cities, monsters may ruin them.

### 3.7 Map generation

World generation runs once per new game, both planes, behind a "Building The Worlds..." progress bar. Constants come from the ReMoM reconstruction of the 1.31 code; full tables are in the World & encounters tab.

- WLD-22 (M) Each plane shall be 60 × 40 squares; walkable land shall be about 15% / 20% / 30% of squares for Small / Medium / Large land size.
- WLD-23 (M) Generation shall run in this order: landmasses, base terrain, climate terrain, nodes, towers, lairs, wizard capitals, neutral cities, terrain specials, roads, autotiling, 10 rivers per plane, desert/terrain shuffle, movement maps, exploration flags.
- WLD-24 (M) The game shall place 30 nodes: 16 on Arcanus with power 5–10 and 14 on Myrror with power 10–20; a node's aura covers as many squares as its power; nodes stay at least 3 squares apart and 2–3 squares from map edges.
- WLD-25 (S) Node type shall be rolled (Sorcery weighted d25 against Chaos d15 and Nature d15); if a plane has more than 9 (Arcanus) or 4 (Myrror) Sorcery nodes, Sorcery nodes shall be converted until Chaos and Nature each reach 6 (Arcanus) or 3 (Myrror).
- WLD-26 (M) Exactly 6 Towers of Wizardry shall be placed at the same coordinates on both planes, at least 10 squares apart (relaxed if placement fails) and at least 4 squares from any node; a tower square becomes grassland on both planes.
- WLD-27 (M) Wizard capitals shall be placed at least 10 (ideally 15) squares apart on their plane, away from nodes, towers and lairs, on a site whose maximum size is at least 8 (AI: 7–8); each starts with population 4, 3 farmers, Barracks, Smithy and Builders' Hall, and 2 units (Spearmen + Swordsmen; Dwarves 2 Swordsmen).
- WLD-28 (M) Up to 15 neutral cities per plane shall be placed at least 5 squares from fortresses and 4 from other cities, nodes, towers and lairs; 75% take their landmass's random race; population is 1 + (d + 1) / 3 + 1d4 (d = difficulty index 0–4), or (d + 1) / 3 + 1d10 for 1 city in 5 on Hard and Impossible.
- WLD-29 (S) Neutral cities shall start with buildings by population (Barracks, Smithy, Builders' Hall, Armory, Granary, Stables, City Walls, Fighters' Guild, Armorers' Guild, Shrine in that order, minus race bans) and a garrison of population/4 best melee plus population/4 best ranged units (melee if none).
- WLD-30 (M) Terrain specials shall appear on about 1 in 17 eligible Arcanus squares and 1 in 10 on Myrror, drawn per terrain from the tables in the World & encounters tab; forests always give wild game and swamps nightshade.
- WLD-31 (S) AI wizards on Hard and Impossible that are not Myrran shall start as Klackons, High Elves, Halflings, High Men or Nomads; Myrran AIs pick a Myrran race.

### 3.8 Encounter guardians and treasure

Every site gets a guardian budget at map creation; guardians and treasure are bought from it. Formulas and tables: World & encounters tab.

- WLD-32 (M) The game shall create 99 encounter records: 12 tower records (6 towers × 2 planes), 30 node records, 25 strong lairs and 32 weak lairs, on random non-ocean squares at least 2 squares apart.
- WLD-33 (M) Guardian budgets shall be: tower 700–1,200; node power² × (5–15) × Magic factor (0.5 / 1 / 1.5); strong lair 100–1,500 (Arcanus) or 200–2,500 (Myrror); weak lair 10–100 (Arcanus) or 10–200 (Myrror); then × 25 / 50 / 75 / 100 / 125% for Intro → Impossible.
- WLD-34 (M) Guardians shall be drawn from one realm: a node's own realm; towers Death 2/6 and Chaos, Life, Nature, Sorcery 1/6 each; temples and ruins Death 3/4, Life 1/4; caves, dungeons, keeps and monster lairs Nature (1.31 bug; intended Death/Chaos/Nature).
- WLD-35 (M) The main guardian shall be the most expensive creature of that realm costing less than budget / d4, in a count of budget / cost (one fewer 50% of the time, max 8); a second, different creature shall fill the remaining budget, total at most 9 units.
- WLD-36 (M) Treasure value shall be the main guardians' cost plus half the second group's, × 4 / (difficulty + 1) below Impossible, × 50–125% on Arcanus or 76–175% on Myrror, minimum 50; it is spent in d15 draws: gold 2/15, mana 2/15, magic item 5/15 (max 3), prisoner hero 1/15 (max 1), spell 3/15 (rarity 1–4), spellbook or retort 2/15.
- WLD-37 (M) A spellbook-or-retort reward shall be a book of the site's realm 75% of the time (never Life with Death books or the reverse) or a retort the wizard lacks 25% (never Myrran); it replaces all gold, mana, items and prisoners of that site. Towers always hold a spell.
- WLD-38 (M) A prisoner hero shall join only if the victorious stack has fewer than 9 units and the wizard fewer than 6 heroes; otherwise the reward is lost.
- **WLD-44 (S)** Treasure quirks of 1.31 to reproduce or decide on: a lair's stored item value is passed as the item kind with no cost cap, so any prefab item the wizard's books allow can drop, whatever the value (ReMoM Lair\_Generate\_Treasure); items won by an AI wizard are created but given to no one, and a prisoner hero is created at the fortress first, so a full fortress stack bumps a unit out (Lair\_Combat); Infernal Power, Divine Power and Famous won as treasure skip the Life/Death book check and the +10 fame (EZ\_SpecialTreasure; all in Lair.c).

### 3.9 Raiders and rampaging monsters

The neutral player spawns raiders from neutral cities and monsters from lairs after the AI wizards move, using two accumulators. In the formulas d = difficulty index (Intro 0 … Impossible 4).

- WLD-39 (M) Raiders: each turn the raider accumulator shall gain 1d(d + 1); at 30 or more it resets and the game shall pick a neutral city with a garrison, a free adjacent land square and at least one wizard's city on the same landmass (up to 1,000 tries).
- WLD-40 (M) A raider party shall have garrison × d / 6 units (× 2/3 if an AI fortress shares the landmass, × 1/2 on Myrror before turn 200, minimum 1), copying random garrison unit types (no ships or settlers; 1.31 bug: never Barbarian Spearmen or Swordsmen; ReMoM Make\_Raiders), at Recruit up to turn 40, Regular to 120, Veteran to 250, Elite after; one garrison unit leaves per 3 raiders. A failed attempt adds 15 to the monster accumulator.
- WLD-41 (M) Rampaging monsters: each turn the monster accumulator shall gain 1d(d + 1); at 50 − 5d it resets, and from turn 50 on the game shall pick an intact lair not guarded by Life creatures on a landmass with a wizard's city, preferring the human's plane.
- WLD-42 (M) The monster stack's budget shall be (1d(d + 1) + 1d(d + 1)) × turn / 5, halved when an AI fortress (but not the human's) is on that landmass; creatures come from the lair guardians' realm (Death if the guardians are normal units) and appear next to the lair.
- WLD-43 (S) Neutral cities shall disband their cheapest unit each turn while the garrison exceeds population (+2 with Granary, +2 with Farmers' Market); neutral cities grow at half rate and stop at population 2 × (d + 1), never above 8.

## 4. Turn structure and economy

Each turn the empire produces five resources — gold, food, production, power and fame — and pays upkeep in gold, food and mana; power is split among mana, research and casting skill.

### 4.1 Turn sequence

1. Player phase: move units, fight, manage cities, cast/continue overland spells, diplomacy.
2. Player presses Next Turn (or all units are out of moves with auto-advance).
3. AI wizards and neutral monsters act.
4. End-of-turn processing: income, upkeep, research progress, spell casting progress, city growth and production, random events, hero/mercenary/merchant offers, reports.

- **TRN-01 (M)** The game shall follow the sequence above; a turn counter shall display the date (one turn = one month, starting January 1400).
- **TRN-02 (M)** A unit with orders (Go To, Patrol, Build Road, Purify, Meld) shall carry them across turns; Wait, Done and Sentry shall skip it in the unit cycle.
- **TRN-03 (M)** A turn-start summary (Chancellor report) shall list completed buildings/units, new spells, events and offers.

### 4.2 Gold

- **ECO-01 (M)** Gold income = city taxes + trade (roads, rivers, shore) + gold specials + markets/banks + selling buildings.
- **ECO-02 (M)** The tax rate shall be set empire-wide in 0.5-gold steps from 0 to 3 gold per citizen; default 1 gold. Tax adds unrest of 0 / 10 / 20 / 30 / 45 / 60 / 75% of citizens at 0 / 0.5 / 1 / 1.5 / 2 / 2.5 / 3 gold.
- **ECO-03 (M)** Gold upkeep shall be charged for buildings and normal units/heroes each turn.
- **ECO-04 (M)** Gold shall buy (rush) a city's current production for gold: 4× the remaining production cost with nothing invested; 3× while the production already invested is less than half of the remaining cost; 2× once it is at least half of the remaining cost, i.e. from one third of the total (ReMoM City\_Cost\_To\_Buy\_Product in City\_ovr55.c, City\_Production\_Cost in ProdScr.c; MOMFAQ's "once half is built" is approximate). AI wizards rush-buy at random multiples of that price (AIBUILD.c). Switching items keeps accumulated production; overflow is lost when switching to a cheaper item.

### 4.3 Food

- **ECO-05 (M)** Each city shall produce food from farmers and terrain; farmers make 2 food each (Halflings 3); each citizen eats 1 and each normal unit costs 1 food. Surplus food sells at 2 food = 1 gold. Farmer food beyond what the land supports (half the catchment food) counts only half, and Halflings or an Animists' Guild make 3 food per farmer, not cumulative (ReMoM City\_Food\_Production).
- **ECO-06 (M)** Surplus food shall drive city growth; deficit shall starve population or units.

### 4.4 Power, mana, research and skill

- **ECO-07 (M)** Magic power shall come from the Wizard's Fortress (1 per spellbook, +5 when the fortress stands on Myrror), melded nodes, religious buildings, Alchemists' Guild etc., and races/spells.
- **ECO-08 (M)** The Magic screen shall split power with three linked sliders ("wands") into Mana, Research and Skill; any slider can be locked. A new game starts at 33% mana, 34% research and 33% skill (ReMoM INITGAME.c).
- **ECO-09 (M)** Mana shall accumulate in a reserve used for casting and spell upkeep.
- **ECO-10 (M)** Casting skill shall cap the mana spent on spells per turn; skill shall grow as power is invested: skill N is reached once total improvement points exceed N × (N − 1), i.e. at N × (N − 1) + 1 points (the step from N to N + 1 costs 2N), with overflow carried over (ReMoM Player\_Base\_Casting\_Skill). A Caster hero stationed in the fortress city adds half its mana pool to overland skill.
- **ECO-11 (M)** Research points (power share + libraries, sages' guilds, universities, wizards' guilds, Sage heroes) shall progress the current research spell.
- **ECO-12 (M)** Gold and mana shall be convertible via Alchemy at 2:1 (1:1 with the Alchemy retort).

### 4.5 Upkeep shortfalls

- **ECO-13 (M)** Upkeep shall be paid from the turn's income first, then reserves. If the human's gold cannot cover unit upkeep, the game shall disband normal units, newest first, until it can (units they carry are lost too); heroes, summoned creatures and ships are not disbanded this way, and no buildings are sold. If the human's mana cannot cover upkeep, the game shall remove, in random order, groups of unit enchantments, city enchantments, global enchantments and summoned creatures until it can. Each loss is reported. AI wizards' reserves are just floored at 0. (ReMoM WIZ\_MatchGoldUpkeep / WIZ\_MatchManaUpkeep; the 1994 manual says buildings are sold at half price — not 1.31 behaviour; whether heroes leave when gold runs out is still to verify in 1.31.)
- **ECO-15 (M)** Unit upkeep shall follow the 1.31 rules: a normal unit's gold upkeep is its production cost / 50, rounded up, except that every race's Spearmen and Dwarven Swordsmen cost no gold (set on game load; ReMoM Patch\_Units\_Upkeep\_And\_Sound in NEXTTURN.c); heroes pay their table upkeep, but Noble heroes and Torin pay no gold; undead normal units pay no gold; AI wizards pay −25% gold on Hard and −50% on Impossible; the empire's total unit gold upkeep is then cut by 1 per fame point, not below 0 (ReMoM Unit\_Gold\_Upkeep, Player\_Armies\_Gold\_Upkeep in CITYCALC.c). Summoned creatures pay their mana upkeep, +50% if undead, × 3/4 (rounded up) with Conjurer, plus the upkeep of each unit enchantment; Channeler halves the wizard's whole mana upkeep (units, city and global enchantments) (ReMoM Unit\_Mana\_Upkeep, Player\_Armies\_And\_Enchantments\_Mana\_Upkeep).

### 4.6 Fame

- **ECO-14 (S)** Fame shall rise from conquering towns of 9+ population, battles that kill 4+ enemy units (+1) or a very rare creature (+1), banishing a wizard (+5), Just Cause (+10 while active) and Legendary heroes; it shall fall by the same rules for losses, razing and hero deaths, never below 0. Each fame point cuts the gold upkeep of normal units and heroes by 1 per turn; fame raises hero, mercenary and merchant offer chances; 40+ fame unlocks champion heroes. Details: Buildings & formulas tab.

### 4.7 Offers: heroes, mercenaries and merchants

Offers are rolled once per wizard per turn, in the order merchant, mercenaries, hero, and never while the wizard has no fortress or is casting Spell of Return. Percentages are per turn.

- ITM-07 (M) Merchant (human only): chance (2 + fame / 25)%, doubled by Famous, capped at 10%; the item is a random prefab from the 250 predefined items, priced at 3 × its value (half with Charismatic), and is offered only if the wizard holds the full 3 × price in gold.
- UNT-13 (M) Mercenaries: chance (1 + fame / 20)%, doubled by Famous, capped at 10% (+10 points for AI wizards); none before turn 30; level from d100 + fame: ≤ 60 Regular, 61–90 Veteran, 91+ Elite; count from a second roll: 1 / 2 / 3 units; any non-fantastic land unit except heroes, settlers, ships, Nomad Magicians and Draconian Engineers; AI wizards roll with the human's fame (1.31 bug); no mercenary or hero offers while 947+ units exist; (ReMoM Generate\_Mercenaries, Determine\_Offer); Arcanus races need a unit or city on Arcanus, Myrran races only if the wizard has a unit or city on Myrror (any owned tower counts for both planes).
- UNT-14 (M) The mercenary price shall be unit cost × (3 + level) / 2 × count (half with Charismatic, but the wizard must hold the full price, 1.31 bug); accepted units appear at the fortress with that level's XP.
- HER-08 (M) Hero offer: chance (3 + fame / 25)%, doubled by Famous, capped at 10% (+10 for AI), then divided by ((heroes owned + 1) / 2 + 1); requires a free hero slot (max 6).
- HER-09 (M) A hero type shall be eligible when (its cost − 100) / 10 ≤ fame and it is alive; Elana and Roland need a Life book; Mortu and Ravashack need a Death book.
- HER-10 (M) The hiring fee shall be cost + level × cost / 4 (half with Charismatic); if the wizard cannot pay the full fee the offer is skipped and that hero gains one level (up to Champion) for a later offer (1.31 bug: affordability is tested before the Charismatic halving). AI wizards pay the base cost only and hire when it is at most 90% of their gold.
- HER-11 (S) Prisoner heroes and Summon Hero shall draw from the first 24 hero types (Brax to Yramrag); Summon Champion from 10 types (Mystic X plus the 9 champions), falling back to any hero if none is eligible (1.31 bug: the fallback tries just one random hero); random offers draw from the first 34 types; Torin is never drawn (ReMoM Pick\_Random\_Hero).

## 5. Cities

Cities are the empire's economic base: each has one race, a population of up to 25 citizens split into farmers, workers and rebels, and builds one item at a time.

### 5.1 Founding and growth

- **CTY-01 (M)** A Settlers unit shall found a city on a valid land tile with no other city within 3 squares, i.e. at least 4 squares away (ReMoM Outpost.c; Fandom Town page); the city takes the settler's race.
- **CTY-02 (M)** A new city starts as an Outpost; it shall grow (or shrink) by a chance per turn until it becomes a city (1 citizen), then grow by population points per turn, at most 1 citizen per turn (growth past the next citizen is lost, 1.31 bug; ReMoM NEXTTURN.c).
- **CTY-03 (M)** Maximum city size shall be half the food of its 21-tile catchment (5×5 minus corners; corrupted squares excluded), plus Granary, Farmers' Market and Wild Game bonuses, capped at 25 (ReMoM City\_Maximum\_Size).
- **CTY-04 (M)** Growth rate shall depend on race, food surplus, Granary/Farmers' Market and spells (e.g. Gaia's Blessing, Stream of Life).
- **CTY-05 (M)** Building Settlers shall cost the city 1 population.

### 5.2 Citizens and unrest

- **CTY-06 (M)** The player shall set the farmer/worker split on the City screen; a minimum of farmers needed to feed the city shall be enforced.
- **CTY-07 (M)** Rebels shall be calculated from tax rate, racial tension with the capital's race, enchantments/curses (Famine +25% unrest; Pestilence +2, Cursed Lands +1 and Dark Rituals +1 rebels; Just Cause −1) (ReMoM City\_Rebel\_Count; no separate conquest term); rebels produce nothing.
- **CTY-08 (M)** Unrest shall be reduced by religious buildings, garrisoned normal units and heroes (1 rebel per 2 units, counted only while other relief is below the rebel count), Oracle, Animists' Guild and spells; a rival's Great Wasting or Armageddon replaces all building relief with +1 / +2 rebels (ReMoM City\_Rebel\_Count).
- **CTY-09 (S)** A city shall turn neutral only through the Rebellion random event (§10.1), which also banishes its summoned creatures; high unrest otherwise only removes output.

### 5.3 Production

- **CTY-10 (M)** Production = workers (2 each; Dwarves and Klackons 3) + farmers (0.5 each) modified by terrain, buildings (Sawmill, Forester's, Miner's, Mechanician's Guild) and minerals.
- **CTY-11 (M)** The city shall build one item: a building, a unit, Housing (faster growth) or Trade Goods (production to gold).
- **CTY-12 (M)** The build list shall show only buildings/units allowed by prerequisites, the city's race and terrain (e.g. Stables need grassland, Shipwrights' need shore).
- **CTY-13 (M)** The player shall buy the current item with gold (see ECO-04).
- **CTY-14 (S)** The Grand Vizier toggle shall let the AI choose city production automatically.
- **CTY-15 (M)** The player shall sell one building per city per turn for one third of its construction cost (City Walls one sixth, minimum 1 gold); buildings another building needs, and the Fortress and Summoning Circle, cannot be sold. The 1994 manual's "half" is wrong for 1.31 (ReMoM City\_Sell\_Building\_Value; Fandom building pages, e.g. Marketplace 100 → 33).

### 5.4 Buildings

| Building | Requires | Effect |
| --- | --- | --- |
| Barracks | — | Unlocks basic units beyond Spearmen |
| Smithy | — | Swordsmen; unlocks Marketplace, Sawmill, Stables |
| Builders' Hall | — | Engineers; unlocks many buildings |
| Shipwrights' Guild | Shore | Triremes |
| Armory | Barracks, Smithy | Halberdiers, missile units |
| Fighters' Guild | Armory | New units start Regular |
| Armorers' Guild | Fighters' Guild | Elite/heavy units (Paladins, Knights) |
| War College | Armorers' Guild, University | New units start Veteran |
| Stables | Smithy, grassland | Cavalry |
| Fantastic Stable | Animists', Armorers' Guild, Stables | Flying/fantastic mounts (Griffins, Pegasai, Dragon Turtle…) |
| Shipyard | Sawmill, Shipwrights' | Galleys, Airships |
| Maritime Guild | Armory, Shipyard | Warships; +1 ship movement |
| Sawmill | Smithy, forest | +25% production |
| Forester's Guild | Sawmill | +2 food, +25% production |
| Miners' Guild | Builders' Hall, hills/mountains | +50% production, +50% mineral bonus |
| Mechanicians' Guild | Miners' Guild, University | +50% production |
| Granary | Builders' Hall | +2 food, growth |
| Farmers' Market | Granary, Marketplace | +3 food, growth |
| Marketplace | Smithy | +50% gold |
| Bank | Marketplace, University | +50% gold |
| Merchants' Guild | Bank, Shipyard | +100% gold |
| Library | Builders' Hall | +2 research |
| Sages' Guild | Library | +3 research |
| University | Sages' Guild | +5 research |
| Alchemists' Guild | Sages' Guild | +3 power; magic weapons |
| Wizards' Guild | Alchemists' Guild, University | +8 research, +3 power (ReMoM City\_Mana\_Production) |
| Shrine → Temple → Parthenon → Cathedral | chain | +1/+2/+3/+4 power, −1 unrest each |
| Animists' Guild | Stables, Temple | 3 food per farmer, −1 unrest, faster healing |
| Oracle | Parthenon, University | −2 unrest, wider scouting |
| City Walls | Builders' Hall | Walls in city combat, +defence |

Building data per [StrategyWiki](https://strategywiki.org/wiki/Master_of_Magic/Buildings); full costs, upkeep and race bans are in the Buildings & formulas and Units & races tabs. Special non-buildable structures: Wizard's Fortress (capital, power, banishment target) and Summoning Circle (where summoned creatures appear).

- **CTY-16 (M)** Every building shall have production cost, gold upkeep and a race allow-list (e.g. Klackons, Lizardmen and Gnolls lack many).

### 5.5 Races

- **CTY-17 (M)** 14 races shall each define: growth modifier, available buildings, unit roster (including unique units such as Elven Lords, Dwarven Hammerhands, Draconian Doom Drakes, Nomad Rangers, Beastmen Manticores, Dark Elf Warlocks, Troll War Trolls), power per citizen, special traits (e.g. Dwarves/Klackons extra production, Halfling lucky, Draconians flying) and tension with other races.

### 5.6 Conquest

- **CTY-18 (M)** When an enemy army defeats a city's defenders, the attacker shall choose to occupy (gain the city and a share of the owner's gold; buildings and citizens are lost in proportion to the fight) or raze it. The gold share is the owner's gold × city population / empire population (a neutral city: 1d10 per citizen). The defender loses fame equal to the city's size (1–5); occupying a town-, city- or capital-size city gives +1 / +2 / +3 fame; razing instead costs fame equal to the size and adds a tenth of every building's cost to the gold. Conquered cities then carry the normal racial unrest against the new owner's capital race; ReMoM has no separate conquest unrest (ReMoM End\_Of\_Combat, City\_Gold, City\_Rebel\_Count). 1.31 bugs on capture: only the old owner's enchantments are removed, so curses the conqueror cast on the city stay and keep costing him upkeep; a captured Oracle does not reveal its wider scouting radius (ReMoM Change\_City\_Ownership, City\_ovr55.c).
- **CTY-19 (M)** Capturing a wizard's capital destroys the Wizard's Fortress (see banishment, §9).

## 6. Units, heroes and items

Four unit classes exist — normal (city-built), fantastic (summoned), heroes and mercenaries — sharing one stat model, moving in stacks of up to 9.

### 6.1 Unit model

- **UNT-01 (M)** Each unit type shall define: figures per unit, melee, ranged (type: missile, magic, boulder) and ammo, defence, resistance, hits per figure, movement points, to-hit/to-defend chance, cost, upkeep (gold+food, or mana for summons), movement types and special abilities.
- **UNT-02 (M)** Unit info windows (right-click) shall show all stats, active enchantments, experience and abilities with help text.
- **UNT-03 (M)** Weapon quality shall be Normal, Magic (+1 to-hit), Mithril (+1 to-hit, +1 attack and defence) or Adamantium (+1 to-hit, +2 attack and defence), set by the producing city: Alchemists' Guild gives Magic, upgraded by mithril or adamantium in the catchment; the Alchemy retort gives Magic; attack and to-hit bonuses apply to melee and to missile, boulder and thrown attacks (ReMoM City\_Best\_Weapon, COMBINIT.c).
- **UNT-04 (M)** Normal units and heroes (not fantastic or undead units) shall gain 1 XP per turn plus combat experience; a hero with Armsmaster also gives every normal unit in its stack (level + 1) × 2 XP per turn (× 3 for Super Armsmaster; only the stack's best Armsmaster counts) (ReMoM Do\_All\_Units\_XP\_Check); levels Recruit 0, Regular 20, Veteran 60, Elite 120 XP; normal-unit XP stops at 120; Ultra-Elite and Champion are reached only through the +1 level from Warlord and the +1 level from Crusade (Crusade also lifts heroes one level); each level adds attack, to-hit, defence, resistance or hits (Units & races tab). Undead units gain no experience.
- **UNT-05 (M)** Damaged units shall heal 5% of total hits per turn in the field, 10% in a city, 1/6 (about 17%) in a city with an Animists' Guild (ReMoM Heal\_All\_Units), plus 20% when stacked with a Healer; lost figures return as hits heal. Undead and Death creatures heal only with Regeneration or life stealing.

### 6.2 Special abilities (examples, all must be supported)

Movement: Flying, Swimming, Sailing, Forester, Mountaineer, Pathfinding, Non-corporeal, Teleporting, Merging, Plane Shift. Combat: First Strike, Negate First Strike, Armour Piercing, Long Range, Lance, Thrown, Breath (Fire/Lightning), Gaze (Stoning/Death/Doom), Poison, Life Steal, Illusion, Immolation, Wall Crusher, Large Shield, Haste. Immunities: Fire, Cold, Lightning, Poison, Stoning, Death, Magic, Missile, Weapon, Illusion. Utility: Healer, Purify, Create Outpost, Construction (roads), Meld with node, Scouting, Wind Walking, Invisibility, Regeneration, Caster (mana pool), Summon demons, Create Undead.

- **UNT-06 (M)** Each ability shall be implemented as a reusable rule usable by units, heroes, items and spells.

### 6.3 Unit actions

- **UNT-07 (M)** The player shall select a stack/unit and Move (click-path), Go To, Patrol, Wait, Done, Sentry/Fortify, Build Road, Purify, Meld, Build Outpost (settle), Disband.
- **UNT-08 (M)** Moving into an enemy stack, lair, node or city shall start combat (after confirmation for sites).
- **UNT-09 (M)** Ships shall carry land units (transport capacity) across water.

### 6.4 Summoned creatures

- **UNT-10 (M)** Summoning spells shall create creatures at the Summoning Circle; each realm has its roster (e.g. Life: Guardian Spirit, Unicorns, Angel, Arch Angel; Death: Skeletons, Ghouls, Night Stalker, Wraiths, Shadow Demons, Death Knights, Demon Lord; Chaos: Hell Hounds, Fire Elemental, Chimeras, Doom Bat, Efreet, Hydra, Great Drake, Chaos Spawn; Nature: War Bears, Sprites, Giant Spiders, Cockatrices, Basilisk, Stone Giant, Gorgons, Behemoth, Colossus, Great Wyrm; Sorcery: Phantom Warriors/Beast, Nagas, Storm Giant, Djinn, Air Elemental, Sky Drake; Arcane: Magic Spirit).
- **UNT-11 (M)** Summoned units shall cost mana upkeep, not gold or food, and shall never gain normal experience levels beyond defaults.

### 6.5 Heroes

- **HER-01 (M)** The game shall offer heroes for hire at random intervals (cost varies; Famous/Charismatic and fame modify odds and price); max 6 heroes at once. A hero offers only if the wizard holds its fee in gold; offered heroes are at most Champion level (ReMoM Hire\_Hero\_Popup); champions need 40+ fame. Declined heroes may return later with more experience.
- **HER-02 (M)** Heroes shall also be summoned (Summon Hero / Summon Champion) or freed from lairs.
- **HER-03 (M)** Exactly 35 hero types shall exist (full list in the Heroes & items tab); the 9 champions (Aerie, Alorra, Deth Stryke, Elana, Mortu, Ravashack, Roland, Sir Harold, Warrax) need 40+ fame to be hired and can be summoned with Summon Champion; Torin the Chosen comes only from the Life spell Incarnation and can be re-summoned at the same level after death.
- **HER-04 (M)** Each hero shall have fixed and random abilities (Leadership, Legendary, Blademaster, Armsmaster, Might, Arcane Power, Prayermaster, Sage, Noble, Agility, Constitution, Charmed, Lucky, Caster).
- **HER-05 (M)** Hero levels (9): Hero 0, Myrmidon 20, Captain 60, Commander 120, Champion 200, Lord 300, Grand Lord 450, Super Hero 600, Demi-God 1000 XP, each raising stats (up to +8 attack, +3 to-hit, +4 defence, +8 resistance, +8 hits) and ability bonuses.
- **HER-06 (M)** A dead hero shall be gone unless resurrected (Resurrection spell); its items go to the battle's winner, except that Banish, Cracks Call, Disintegrate, Dispel Evil, Holy Word and Unsummon destroy them.
- **HER-07 (S)** Caster heroes shall have their own mana pool and cast known combat spells in battle.

### 6.6 Magic items

- **ITM-01 (M)** Each hero shall have 3 item slots: one weapon slot whose allowed types depend on the hero (melee: sword, mace, axe; melee or missile: adds bow; magic: wand, staff; any), one jewelry slot, and a third slot that is armour (shield, chain, plate) for melee heroes or a second jewelry slot otherwise.
- **ITM-02 (M)** Items shall grant stat bonuses and powers; powers depend on the creator's realms.
- **ITM-03 (M)** Enchant Item (≤200 mana) and Create Artifact shall open an item designer to choose type, appearance, name, bonuses and powers; cost = base item cost + power costs (Heroes & items tab); at most 4 powers per item; Artificer −50% and Runemaster −25%, additive.
- **ITM-04 (M)** Items are also found in lairs, offered by merchants and dropped by dead enemy heroes.
- **ITM-06 (M)** Spell charges on an item shall let the hero cast that spell in combat the given number of times per battle without using the wizard's mana.
- **ITM-05 (M)** An item vault (Armies → Items) shall store up to 4 spare items; the player can equip or swap items between heroes (sending to a hero away from the fortress costs 20 mana) and break an item on the anvil for 50% of its full value in mana (ReMoM Move\_Item, Destroy\_Item in ItemScrn.c). 1.31 bug: the Artificer and Runemaster discounts lower only the mana paid at the forge, not the item's stored value, so with both retorts an item costs 25% and breaks for 50%, a mana profit.

### 6.7 Mercenaries

- **UNT-12 (S)** Mercenary offers (1–3 normal units, up to Elite) shall arrive randomly (base 1% per turn, +1% per 20 fame); unit count and experience come from d100 + fame rolls; Myrran races only while the wizard has a unit or city on Myrror (UNT-13); accepted units join at the fortress.

## 7. Magic system

214 spells in six realms (5 book realms × 40, plus 14 Arcane; full list in the Spell reference tab) are researched one at a time, cast overland or in combat with mana, limited by casting skill, and can be dispelled.

### 7.1 Realms and rarity

| Realm | Theme |
| --- | --- |
| Life (white) | Healing, protection, holy enchantments, Angels |
| Death (black) | Undead, life drain, curses, demons |
| Chaos (red) | Fire, lightning, destruction, warping |
| Nature (green) | Earth, terrain, beasts, giants |
| Sorcery (blue) | Air, illusion, dispelling, counter-magic |
| Arcane (no books) | 14 spells researchable by every wizard: Magic Spirit, Dispel Magic, Spell of Return, Summoning Circle (common); Detect Magic, Disenchant Area, Enchant Item, Recall Hero, Summon Hero (uncommon); Awareness, Create Artifact, Disjunction, Summon Champion (rare); Spell of Mastery (very rare). Every wizard knows Magic Spirit from the start (ReMoM Init\_Computer\_Players\_Spell\_Library) |

- **MAG-01 (M)** Each book realm shall have 40 spells: 10 common, 10 uncommon, 10 rare, 10 very rare.
- **MAG-02 (M)** Books owned shall set how many spells of each rarity become available (1 book: 3 common + 1 uncommon; 10+ books: all 40; full table in the Spell reference tab).

### 7.2 Spell categories

| Category | Where | Example |
| --- | --- | --- |
| Summoning | Overland | Fire Elemental, Sky Drake |
| Unit enchantment | Overland and combat | Flame Blade, Holy Armor, Flight |
| City enchantment | Overland | Wall of Fire, Gaia's Blessing, Consecration |
| City curse | Overland, on enemy city | Famine, Pestilence, Chaos Rift, Evil Presence |
| Global enchantment | Overland, persistent | Eternal Night, Armageddon, Crusade, Time Stop, Charm of Life, Nature's Wrath |
| Instant (overland) | Overland | Earthquake, Call the Void, Change Terrain, Fire Storm, Disenchant Area |
| Combat instant | Combat only | Fire Bolt, Healing, Lightning Bolt, Flame Strike, Holy Word, Death Spell |
| Combat enchantment | Combat, battlefield-wide | Prayer, High Prayer, Darkness, Mana Leak, Call Lightning |
| Special | Overland | Spell of Return, Spell of Mastery, Planar Travel, Spell Binding, Drain Power, Cruel Unminding, Subversion |

- **MAG-03 (M)** Each spell shall define realm, rarity, category, research cost, casting cost (overland and/or combat), upkeep per turn, target type, resistance modifier and effect.

### 7.3 Research

- **MAG-04 (M)** The Research screen shall offer up to 8 researchable spells drawn at random from the wizard's unlocked pool, where each realm contributes only its lowest rarity that still has unresearched spells; offered spells stay on the list until researched, and the list is sorted by turns to research; the player picks one (ReMoM Player\_Research\_Spells, Build\_Research\_List).
- **MAG-05 (M)** When complete, the spell is added to the spellbook and a new pick is offered.
- **MAG-06 (M)** Spells may also be obtained from lairs, trades, conquered fortresses (when banishing a wizard), and Spell Binding/Drain Power interactions.
- **MAG-07 (M)** Research costs shall be reduced by book count (8+ books in a realm: −10% per book above 7) and retorts (Sage Master +25% research points, realm Mastery +15%, Conjurer for summons, Runemaster for Arcane). Research cost ranges: common 20–250, uncommon 300–800, rare 880–1,700, very rare 1,850–6,000 (manual).

### 7.4 Casting

- **MAG-08 (M)** The Spells button shall open the spellbook (paged by category, showing cost and turns to cast); the player picks one spell to cast overland.
- **MAG-09 (M)** Overland casting shall consume mana up to the casting-skill limit per turn; spells costing more than skill take several turns. Only one overland spell is cast at a time; it may be cancelled.
- **MAG-10 (M)** Targeted spells shall prompt for a target (unit, city, tile, wizard, node) after completion, validating legality (e.g. own/enemy, plane, visibility).
- **MAG-11 (M)** Combat spell mana cost shall be multiplied by distance from the fortress city (larger of x/y tile distance): ×0.5 at the fortress, ×1 at 1–5 tiles, ×1.5 at 6–10, ×2 at 11–15, ×2.5 at 16–20, ×3 at 21+ or on the other plane; Channeler caps it at ×1. Base costs cast in one battle cannot exceed casting skill; heroes and caster units use their own mana and ignore distance.
- **MAG-12 (M)** Casting cost shall be reduced by realm book count (8+ books), masteries, Runemaster, Conjurer and Artificer (item spells); the reductions add up with no cap, so 100% or more makes a spell free or negative (1.31 bug). Evil Omens raises Life and Nature overland costs by 50% for every wizard, its caster included, while combat casting costs ignore it (1.31 bugs; ReMoM Casting\_Cost, Casting\_Cost\_Reduction in NEXTTURN.c, CMBMAGIC.c).
- **MAG-13 (M)** A wizard without a fortress (banished) shall be unable to cast overland until Spell of Return completes; combat casting remains via heroes only.

### 7.5 Enchantment upkeep and dispelling

- **MAG-14 (M)** Persistent enchantments shall cost mana upkeep each turn and be listed on the Magic screen with the option to cancel.
- **MAG-15 (M)** Dispel Magic, Disenchant Area, Disjunction and Disjunction True shall remove enchantments with chance = dispel strength / (dispel strength + spell cost), modified by retorts: Archmage and each realm Mastery count the target's cost double (both: triple), Runemaster doubles the dispel mana, and the True versions count 3× their mana. 1.31 bugs: combat Dispel Magic never removes Invulnerability and rates every unit enchantment at 5× its cost; on the human's Disjunction and Spell Binding the target's Archmage and Mastery raise the chance instead of lowering it and Runemaster is ignored (ReMoM Spells131.c, SPLMASTR.c).
- **MAG-16 (S)** Defensive globals: Spell Ward (city), Counter Magic (combat), Suppress Magic (global), Detect Magic (see others' spells and research), Awareness (see all cities).
- **MAG-17 (S)** A global enchantment cast by a rival shall be announced with an animation; casting a global already owned by another wizard shall trigger a dispel contest.

### 7.6 Spell of Mastery

- **MAG-18 (M)** The Spell of Mastery (Arcane, very rare) shall be researchable by every wizard, entering the research list only once fewer than 8 other spells remain (ReMoM Player\_Research\_Spells) (manual: 60,000 research, less research already spent; a wizard with 11 books in any one realm pays 3,000 less, per ReMoM Init\_Summoning\_Circle\_And\_Spell\_Of\_Mastery) and cost 5,000 mana to cast. While it is being cast, the caster's fortress glows and every wizard is notified. Rivals do not declare war automatically in 1.31: each turn of casting lowers every other wizard's relation with the caster by 25 (−50 / 2, before personality modifiers), and AI hostility checks favour Jihad against the caster (AI-07); the intended 10% war roll on that relation change tests the wrong spell and never fires (1.31 bug; ReMoM Diplomacy\_Growth\_For\_Enchantments in NEXTTURN.c, Change\_Relations\_For\_Enchantments in Spells128.c, Change\_Relations in DIPLOMAC.c).
- **MAG-19 (M)** Completing it shall banish all other wizards permanently and win the game (see §10).

## 8. Tactical combat

Battles are fought on a separate isometric grid of 21 × 22 cells (CMB-20) in alternating turns, up to 50 turns, with both wizards able to cast one spell per combat turn.

### 8.1 Starting and ending a battle

- **CMB-01 (M)** Combat shall start when a stack enters a tile with enemy units, a city, a node or a lair; the defender's terrain, city walls and enchantments shape the field.
- **CMB-02 (M)** Every battle the human takes part in shall open the tactical combat screen unless the Strategic Combat Only setting is on; on that screen the Auto toggle hands the human side to the computer. Battles between computer players, and all battles while Strategic Combat Only is on, shall be resolved by the strategic formula (CMB-30) (ReMoM Combat, call to Strategic\_Combat, in Combat.c). 1.31 has no pre-battle Manual / Auto choice; offering one would be a remake deviation and must be labelled as such.
- **CMB-03 (M)** A battle shall end when one side has no units, a side flees, or after 50 turns (attacker retreats).
- **CMB-04 (M)** Flee: each fleeing normal or summoned unit shall have a 50% chance to be lost and each hero 25% (0% for the human on Intro and Easy; AI and neutral units always roll); units under Black Sleep, Confusion or an unbroken Web cannot flee and are lost; surviving attackers return to the square they attacked from; surviving defenders move to free adjacent squares (not lairs) and any that find no room are lost; at sea, fleeing attackers without enough transport capacity (and no Wind Walker) also lose every unit that cannot fly or swim (ReMoM Retreat\_From\_Combat).
- **CMB-05 (M)** After combat a results screen shall show losses, fame, gold/mana gained, experience, and prompt to raze/occupy a captured city.

### 8.2 Turn mechanics

- **CMB-06 (M)** Each unit shall have movement points per combat turn; actions are Move, Melee attack, Ranged attack, Wait, Done, Cast (heroes/caster units), and Special (breath, gaze, summon). A melee attack uses half the unit's full movement (rounded up); a ranged attack ends the shooter's movement, but only by removing 10 movement points, so a unit with more than 10 (e.g. a hasted fast shooter) can still move and shoot again (1.31 bug; ReMoM Battle\_Unit\_Attack); casting by a hero uses all remaining movement.
- **CMB-07 (M)** Melee shall resolve simultaneously figure-by-figure: each attack point rolls to-hit (30% base); each defence point rolls to-block (30% base); each +1 to-hit adds 10%; Lucky adds 10% to hits, blocks and resistance; every attacking figure rolls separately and the defender's shields apply against each; damage reduces hits, killing figures in order. Two 1.31 quirks to keep for fidelity: in melee the defender's to-block bonus (Lucky, Prayer, High Prayer) is subtracted from the attacker's to-hit and also applied to its own blocks, so it counts twice; thrown, breath and gaze attacks get no to-hit bonus from weapon quality, Holy Weapon or items (ReMoM Combat.c OGBUG notes).
- **CMB-08 (M)** Counter-attack: the defender strikes back simultaneously unless the attacker has First Strike (negated by Negate First Strike).
- **CMB-09 (M)** Ranged attacks shall use limited ammo; missile and boulder attacks lose 10% to-hit per full 3 tiles of distance (30% at 0–2, 20% at 3–5, 10% at 6+, as MOMFAQ says; the manual's 3–4 / 5+ is wrong; see CMB-23), Long Range caps the penalty at −10%; magic ranged attacks have no distance penalty and ignore Weapon Immunity; Missile and Magic Immunity count as 50 shields, Weapon Immunity raises shields to 10.
- **CMB-10 (M)** Special attacks (Gaze, Breath, Poison, Life Steal, Doom, Illusion, Thrown) shall resolve before/with melee per their rules.
- **CMB-11 (M)** Resistance rolls (d10 vs resistance minus spell modifier) shall resolve curses and save-or-die effects.

### 8.3 City and site combat

- **CMB-12 (M)** City combat shall include buildings on the field, City Walls (+3 defence for defenders behind them, +1 for flyers; Wall Crusher breaches a section 50% of the time adjacent, 25% at range, cutting the bonus to +1; magic walls cannot be crushed, only dispelled), Wall of Fire / Wall of Darkness enchantments, and city enchantments affecting combat (Heavenly Light, Cloud of Shadow). 1.31 code: a defender inside a walled city attacked from outside gets +3 defence on a cell that still has wall and +1 otherwise, and every defending unit in a city battle gets another +3 defence (1.31 bug; ReMoM Battle\_Unit\_Process\_Attack, Calc\_Battlefield\_Bonuses).
- **CMB-13 (M)** Combat in a node aura shall apply node effects (WLD-14).
- **CMB-14 (S)** The battlefield shall reflect the contested tile: combat move cost 1/2 on roads and in cities, 2 in hills, rivers, rough ground and trees, 1 elsewhere; in ocean battles only flying, sailing and swimming units fight and passengers sink with their ship.

### 8.4 Spells in combat

- **CMB-15 (M)** The wizard and each caster hero/unit shall cast at most one spell per combat turn each, paying the distance-modified cost (MAG-11).
- **CMB-16 (M)** Combat spells shall include direct damage, unit buffs/debuffs, battlefield enchantments, summons into combat (e.g. Phantom Warriors) and counter-magic (Counter Magic, Dispel Magic).
- **CMB-17 (S)** Combat-time global effects from overland enchantments (Crusade, Holy Arms, Zombie Mastery, Charm of Life, Time Stop) shall apply automatically.

### 8.5 Consequences

- **CMB-18 (M)** Killed units shall be removed; Death realm effects (Zombie Mastery, Animate Dead) can raise undead from the dead after combat.
- **CMB-19 (M)** Winning shall grant experience to survivors and fame to the wizard; losing a stack shall reduce fame.

### 8.6 Battlefield, rolls and battle rewards

These rules settle the open combat questions from the 1.31 code; layouts and AI scoring are in the Combat details tab.

- CMB-20 (M) The battlefield shall be an isometric grid of 21 × 22 cells (32 × 16 pixels each) built from the contested square's terrain; cities, towers, nodes and lairs place a central structure, and a city occupies a 4 × 4 cell area enclosed by walls when it has City Walls, Wall of Fire or Wall of Darkness.
- CMB-21 (M) Each side shall deploy in 3 rows × 4 columns (12 slots): melee units in front, ranged units behind; with more than 5 ranged units, those with the best melee move forward until 4 units stand in front. Defenders deploy in the centre (skipping wall corners and the central structure), attackers on the far side.
- CMB-22 (M) Each attack or defence point shall roll 1d10: a hit when the roll is at least 8 − to-hit bonus (tenths) or is 10; a block when at least 8 − to-block bonus. Base 30%, never below 10%.
- CMB-23 (M) Missile and boulder attacks shall lose 10% to-hit per full 3 cells of distance (larger of x/y): 0–2 cells none, 3–5 −10%, 6–8 −20%, and so on; Long Range caps the penalty at −10%; magic ranged attacks have no penalty. This follows MOMFAQ, not the manual's 3–4 / 5+ bands.
- CMB-24 (M) Ranged ammunition: normal units' missile and boulder shots per their data; normal units with magic ranged attacks, Sprites and Storm Giants 4 shots; Shadow Demons and Demon Lord 8; Djinn, Efreet and heroes pay 3 mana from their own pool per magic shot. A ranged attack ends the shooter's movement, so a unit normally fires once per combat turn (exception in CMB-06).
- CMB-25 (M) Resistance checks shall roll 1d10 and fail when the roll exceeds resistance + modifier; bonuses: Charmed +30, Magic Immunity +30 against Nature, Chaos and Death, Righteousness +30 against Chaos and Death, Elemental Armor +10 or Resist Elements +3 against Chaos and Nature, Bless +3 against Chaos and Death, Resist Magic +5.
- CMB-26 (M) Surviving units of the winner (normal units, heroes and Torin; not summoned creatures) shall gain 2 XP per enemy unit killed and per unit raised as undead or zombies.
- CMB-27 (M) Battle fame: the winner gains +1 when at least 4 enemy units died (and the loser loses 1 if its fame is above 20); +1 more if an enemy unit costing 600 or more died; each hero lost costs (level + 1) / 2 fame.
- CMB-28 (M) A battle still running after combat turn 50 shall end as a defender victory.
- CMB-29 (S) The computer side (AI wizard, neutral or Auto) shall choose one spell per turn by scoring every castable combat spell against the battle state (attacking or defending, enemy realms, damaged units) and pick targets with spell-specific rules (Healing, Warp Wood, Warp Creature, Disintegrate, Dispel Magic, Holy Word, Darkness/True Light).
- CMB-30 (M) Strategic combat (every battle without the tactical screen, CMB-02) shall be resolved by formula, not by simulating the battlefield. Each side sums effective hits (hits × 3, scaled ×0.5 / 0.6 / 0.7 / 0.8 at defence 0–3 and × (defence − 2)² / 2 above 3), ranged strength and melee strength (per unit: figures × 40 / 7, / 3 or × 2/3 at strength 1–3, figures × 20 × (strength − 2) above 3, plus terms for thrown, breath, gaze and attack abilities); a wizard side adds spell attack, ranged and healing strength from its books and casting skill and spends mana each round. Up to 3 ranged rounds run while either side has ranged strength above 10, then melee rounds until one side's melee strength is 10 or less; each round deals (strength + spell attack) × 1d10 / 100 damage and cuts the hit side's strengths in proportion. Every unit of the loser dies; the winner loses the same share of its hits as of its effective hits, spread as damage over its units by weighted random picks; no hero items change hands. AI wizards get +50% on every term in battles without the human. 1.31 bugs: when neither side ends above 10 melee strength the winner is undefined; the defender's spell attack is overwritten instead of added; melee-round healing reads the ranged-magic value; a unit with 0 melee adds nothing for its thrown, breath or gaze attack (ReMoM Strategic\_Combat, Get\_Effective\_Hits, Get\_Effective\_Ranged\_Strength, Get\_Effective\_Melee\_Strength in Combat.c).
- CMB-31 (M) Moving onto an enemy city with no units in it shall capture the city without a battle (ReMoM Combat, call to Combat\_City\_Capture, in Combat.c).

## 9. Diplomacy, AI wizards and banishment

Wizards meet on contact, then negotiate treaties, trade spells and gold, and can be banished by losing their fortress city.

### 9.1 Contact and relations

- **DIP-01 (M)** Two wizards shall establish contact when their units/cities see each other; only then can they talk.
- **DIP-02 (M)** Each AI wizard shall keep a relation score toward each other wizard, shown as a mood meter on the Magic screen, moved by treaties, gifts, border pressure, broken promises, realm opposition (shared and Life books raise the base rating, Death books lower it), large armies near their cities, Subversion and Aura of Majesty, and globals cast; relations drift back to the base rating, and each request uses up some of the AI's patience.
- **DIP-03 (M)** The Magic screen shall show each known wizard's portrait, gems for state (none, Wizard Pact, Alliance, War) and, with Detect Magic, current spell being cast.

### 9.2 Diplomatic actions

| Action | Effect |
| --- | --- |
| Propose Wizard Pact | Non-aggression; needs good relations; neither side brings troops near the other's cities |
| Propose Alliance | Pact plus mutual defence |
| Propose Peace Treaty | Ends a war; protection for 8–13 turns; attacking during it is remembered permanently |
| Declare War on another wizard | Ask partner to join a war against a third wizard |
| Break Wizard Pact / Break Alliance; Break Alliance with another wizard | Ends your own treaty (permanent reputation loss with all wizards), or asks a partner to drop its alliance with a third wizard |
| Offer Tribute | Give gold, mana or a spell to improve relations (spells count most) |
| Exchange Spells | Trade a known spell for one of theirs, within realms both can learn; giving the stronger spell earns goodwill |
| Threaten to Attack | May yield tribute, a peace offer, indifference or immediate war; attacking a wizard's city is an automatic declaration of war |

- **DIP-04 (M)** The communication screen shall support all actions above; the AI shall accept or refuse with in-character dialogue and may initiate its own proposals or demands.
- **DIP-05 (M)** Breaking a treaty (attacking a pact partner) shall worsen relations with that and other wizards.
- **DIP-06 (S)** AI wizards may cast curses and attack the player's cities based on hostility, power and personality.

### 9.3 AI behaviour

- **AI-01 (M)** Each AI wizard shall have a personality (Maniacal, Ruthless, Aggressive, Chaotic, Lawful, Peaceful) and an objective (Pragmatist, Militarist, Theurgist, Perfectionist, Expansionist) driving diplomacy, research and build choices.
- **AI-02 (M)** AI shall expand, build, research, cast globals, hire heroes, clear lairs and attack.
- **AI-03 (M)** Difficulty shall scale AI hostility and AI advantages: extra picks (13 on Hard, 15 on Impossible), faster outpost growth (×1.5 / ×2 / ×4 on Normal / Hard / Impossible; 1.31 bug: also applied to the human's outposts, ReMoM All\_Outpost\_Population\_Growth), unit gold upkeep −25% on Hard and −50% on Impossible (ReMoM Unit\_Gold\_Upkeep) and knowledge of the player's fortress location (MOMFAQ §10.8; exact multipliers in AI-09 and AI-10).
- **DIP-12 (S)** Right-clicking a rival's portrait on the Magic screen shall show its Mirror: books, retorts, gold, mana, fame, heroes, personality, objective and current relation.
- **AI-04 (S)** Neutral monsters and raiders shall be controlled by a separate neutral AI.

### 9.4 Fortress and banishment

- **DIP-07 (M)** Each wizard's Fortress shall stand in one city; losing that city banishes the wizard.
- **DIP-08 (M)** A banished wizard keeps other cities and units but gets no power income, cannot cast any spell overland or in combat except Spell of Return (1,000 mana, starts automatically), and keeps paying upkeep; on completion the new fortress and Summoning Circle appear in a chosen city, which becomes the capital.
- **DIP-09 (M)** A wizard shall be eliminated when its last city falls, when its fortress falls while it has no other city, less than 1 mana, or a casting skill (own plus heroes') below 40, or when Suppress Magic counters its Spell of Return; its cities go neutral and its enchantments and summoned creatures vanish.
- **DIP-10 (M)** The conqueror of a fortress shall gain half the victim's mana reserve, up to 2 random spells the victim knew that the conqueror can learn, +5 fame and half the victim's gold reserve (1.31 code). Every other wizard's relation with the conqueror drops by 20. Spells are looted only when the victim is an AI; a wizard that banishes the human gets none (1.31 bug, ReMoM CONQUEST.c). A banished human is told how many turns Spell of Return needs at least and offered the chance to resign.
- **DIP-11 (S)** The Summoning Circle shall be relocatable with the Summoning Circle spell; the fortress moves only with Move Fortress (Nature, rare) or by returning from banishment.

### 9.5 AI hostility, diplomacy points and difficulty

Each AI holds diplomacy points (DP, −100 to +100) and a hostility level toward every wizard; personality and difficulty shift both. Tables: AI & diplomacy tab.

- AI-05 (M) Personality modifiers (PM) shall be Peaceful +20, Lawful +10, Aggressive −10, Ruthless −30, Maniacal −50, Chaotic random −40 to +40 each turn; Lawful doubles oath-breaking penalties and always breaks a treaty formally before attacking; Maniacal halves DP gains and doubles losses; a Chaotic AI declares war unprovoked on a contacted wizard with chance d / 300 per turn (0% on Intro, about 1.3% on Impossible; ReMoM DIPLOMAC.c).
- AI-06 (M) Objectives shall bias choices: Expansionist and Aggressive build Settlers twice as often; Militarist builds or summons units twice as often; Perfectionist casts self-enchantments and builds improvements twice as often; Theurgist favours mana buildings and nodes. Personality and objective are rolled at game start, weighted by the AI's books.
- AI-07 (M) Each AI shall re-evaluate hostility toward each wizard every 3–25 turns: a treaty sets None; at war it is Warlike plus a Jihad check (Maniacal 40%, Ruthless 20%, Chaotic 10%; 75% against a Spell of Mastery caster); otherwise it climbs one level per successful d100 roll against (|DP| / 2 + 25) ± PM when DP < 0, or ((100 − DP) / 4) ± PM − 5 per treaty violation when DP ≥ 0.
- AI-08 (M) Hostility levels shall drive attacks: None never attacks on purpose (but takes unguarded nodes and towers); Annoyed attacks units when stronger and cities only with 2× the garrison; Warlike attacks at even odds or better; Jihad attacks relentlessly and pulls troops from garrisons.
- DIP-13 (M) DP shall drift 1 point per turn toward the AI's base value; four temporary modifiers (Treaty, Peace, Exchange, Cold Shoulder) recover 10 per turn; each exchange costs −10 on all four and a refusal −20 on the relevant one; the AI refuses to talk when Cold Shoulder + core reaction < −100. Charismatic sets the Treaty and Exchange bases to 60.
- DIP-14 (M) Treaty thresholds: Wizard Pact needs DP ≥ 11 (+20 DP, then +1d3 per turn); Alliance needs DP ≥ 51 (+20 DP, +1d6 per turn); Peace Treaty is accepted only by an AI losing the war (+40 DP, lasts 1d6 + 7 turns; ReMoM Declare\_Peace, see the AI & diplomacy tab for two 1.31 bugs).
- DIP-15 (M) Penalties: ending a Wizard Pact or Alliance (ReMoM Break\_Treaties, DIPLOMAC.c) shall mark both wizards as treaty breakers, cut their mutual relation by 1d20, set their treaty, exchange and peace modifiers to −200 and lower every other wizard's hidden relation by 5 (permanent). 1.31 bugs: the −10 / −20 oath-breaker penalty (doubled for a Lawful breaker) is applied with the wrong sign and raises the breaker's hidden relation; the −5 from other wizards lands on the victim; and when the human attacks a treaty partner the game names the victim as the breaker (ReMoM Combat.c, call to Break\_Treaties), so in practice the human takes the −5. The LP figures (−40 DP, −12 DP, −5 core reaction) are not in this code: unverified; a unit ending its turn within 2 squares of an AI city has a 10% chance of −1d10/2 DP (certain on the first turn under a treaty, which breaks if not fixed within 3 turns); military strength at least double the AI's has a 1-in-20 chance per turn of −10 DP; empires of 11–15 / 16–20 / 21+ cities lose 2 / 5 / 10 DP on a 1-in-4 paranoia roll (Normal, medium land).
- DIP-16 (M) Threatening an AI shall cost −50 on all temporary modifiers and −30 core reaction; on a 1-in-20 check per turn (a second one for non-Lawful Militarists and Expansionists) the AI declares war when visible relation + hidden relation (paranoia, oath-breaker penalties) + an army-superiority term + a personality term (Maniacal 0, Ruthless 10, Aggressive 20, Chaotic 30, Lawful 40, Peaceful 50) ≤ −150. No AI declares war on the human on its own before turn 100 (ReMoM DIPLOMAC.c, TBL\_AI\_PRS\_IDK\_Mod).
- DIP-17 (S) An ally asked to join a war shall agree 25% of the time and otherwise demand a spell the player knows and it lacks; capturing an AI city or attacking its fortress is an automatic war.
- AI-09 (M) AI cities (not neutral) shall get difficulty multipliers on population growth, outpost growth, production, gold, mana, food and research, and a discount on building upkeep: Easy 125% / 90% upkeep, Normal 150% / 75%, Hard 200% / 60% (research 110%), Impossible 400% / 30% (research 150%); AI unit gold upkeep is −25% on Hard and −50% on Impossible; AI fortress power is scaled the same way (1.31 bug: scaled city values above 255 wrap around; ReMoM Do\_City\_Calculations).
- AI-10 (M) AI wizards shall get 11 / 13 / 15 picks on Normal and below / Hard / Impossible, and on Hard and Impossible start with extra known spells of their main realm and value human cities +5 / +10 higher as targets.

## 10. Events, victory and scoring

The game is won by eliminating every rival wizard or by casting the Spell of Mastery; random events perturb the economy throughout.

### 10.1 Random events

| Event | Effect |
| --- | --- |
| Bad Moon | Religious buildings give Death wizards double power and Life wizards half (ReMoM City\_Mana\_Production); ends as in EVT-06 |
| Good Moon | Reverse of Bad Moon; ends as in EVT-06 |
| Red / Green / Blue Conjunction | Power from nodes of that colour (Chaos / Nature / Sorcery) doubled, other nodes halved; ends as in EVT-06 |
| Mana Short | No magic power from any source for any wizard, upkeep still due; ends as in EVT-06 |
| Disjunction | All global enchantments of every wizard destroyed |
| Great Meteor | Strikes a city with the effect of Call the Void (buildings, units and citizens hit) |
| Earthquake | Hits a city with the effect of the Earthquake spell |
| Plague | A city suffers Pestilence that cannot be dispelled; 5% chance per turn to end |
| Rebellion | A city becomes neutral; summoned creatures in it are banished |
| Piracy | Pirates take 30–50% of a wizard's gold |
| Depletion | A mineral special near a city disappears permanently (1.31 bug: never fires, see EVT-07) |
| New Minerals | A coal, gold, gems, mithril, adamantium or quork deposit appears near a city (1.31 bug: never fires, see EVT-07) |
| Population Boom | A city's growth rate doubles; 5% chance per turn to end |
| Donation | A merchant gives a large sum of gold |
| Gift | (The Gift) a god grants a powerful artifact |
| Diplomatic Marriage | A neutral city's ruler offers union; accepting gives the city |

- **EVT-01 (M)** Events shall be checked every turn, with a chance that rises the longer none has occurred (EVT-03); bad events lean toward the leading wizard and good ones toward trailing wizards; each event shows with an announcement dialog and, for timed events, an end notice.
- **EVT-02 (S)** Events shall not be preventable by spells or buildings; the Random Events setting turns them off entirely.

### 10.2 Victory and defeat

- **WIN-01 (M)** Conquest victory: all rival wizards eliminated (no fortress and no cities).
- **WIN-02 (M)** Magic victory: the Spell of Mastery completes for the player.
- **WIN-03 (M)** Defeat: the player is eliminated, or a rival completes the Spell of Mastery.
- **WIN-04 (M)** Victory/defeat shall play an ending cinematic.

### 10.3 Scoring and Hall of Fame

- **WIN-05 (M)** The final score shall be (2 per fame point + 1 per spell known + total population of own cities / 2 + 50 per wizard defeated + 250 for casting the Spell of Mastery + 2,000 − 2 per turn while the player keeps a fortress and no rival cast the Spell of Mastery) × difficulty (Intro 0.5, Easy 0.75, Normal 1, Hard 2, Impossible 3), shown as a percentage of 8,000 (1.31 code in ReMoM SCORE.c; MOMFAQ §10.7 gives 200 per wizard). 1.31 bug: the 2,000 − 2 per turn term has no floor, so after turn 1,000 it lowers the score (ReMoM End\_Of\_Game\_Score\_Draw).
- **WIN-06 (M)** The Hall of Fame shall list the top 10 scores with wizard name, race and score; it is viewable from the main menu.
- **WIN-07 (S)** The Historian advisor shall chart each wizard's power over time during play.

### 10.4 Event timing and amounts

One event check runs per turn, after research and before upkeep; the values below are from the 1.31 code and replace the earlier "per game year" wording of EVT-01.

- EVT-03 (M) Each turn an event shall fire when 1d512 ≤ (turns since the last event) × 50 / 67 / 75 / 80 / 100% (Intro → Impossible); no event fires in the first 5 turns after starting or loading a game.
- EVT-04 (M) The game shall pick 1 of 18 event types (up to 5 tries) and a victim by weighted lottery on each wizard's Astrologer total (magic power + research + army): bad events weight by the total, good events by 600 − total. An event already running, or a second moon, conjunction or Mana Short while one is active, is rejected.
- EVT-05 (M) Event rules: Great Meteor and Diplomatic Marriage not before turn 150; Piracy needs 100+ gold and takes 30–50% (rounded to 10); Donation gives 105–600 gold; Rebellion never hits the fortress city, a city with a hero, or a city with more summoned than normal units; city events pick a city with racial unrest of 1 or less.
- EVT-06 (M) Plague shall remove 1 population with chance (population − 1) / 10 per turn (not below 2; ReMoM Event\_Twiddle) and, like Population Boom, end with 5% per turn after its 4th turn; moons, conjunctions and Mana Short shall end with chance (turns active − 2) / 20 per turn after their 4th turn.
- EVT-07 (M) The Gift shall give a random prefab artifact allowed by the victim's books; Disjunction removes every overland enchantment and fires only if one exists; Depletion and New Minerals are meant to fire only where a valid mineral square exists near the victim's city; in 1.31 neither ever fires, because the city search tests the wrong "not found" value and the event is always cancelled (ReMoM Depletion\_Event, New\_Mineral\_Event in WZD\_o143.c; Determine\_Event in EVENTS.c). The Gift's item reaches only the human; for an AI victim the item is created but given to no one (1.31 bug, ReMoM EVENTS.c).
- EVT-08 (S) Turning Random Events off in Settings shall mark every event as disabled for the rest of the game.

## 11. User interface, advisors and persistence

Play runs from one main map screen with seven top-bar buttons, plus dedicated screens for cities, magic, armies, research and combat; every element has right-click help.

### 11.1 Main screen

- **UI-01 (M)** The main screen shall show the map, minimap, selected stack panel, gold/mana totals and per-turn change, and Next Turn button.
- **UI-02 (M)** Top bar buttons shall be: **Game** (save, load, settings, quit), **Spells** (spellbook / cast), **Armies** (unit list, heroes, item vault), **Cities** (city list and production), **Magic** (power sliders, wizards, enchantments, alchemy), **Info** (advisors), **Plane** (switch Arcanus/Myrror).
- **UI-03 (M)** Right-click on any unit, city, tile, button or spell shall open a context help window; the in-game help shall describe every rule term.
- **UI-05 (M)** Left-click shall select and move, right-click shall give help; the City screen shall show a cityscape picture of its buildings, a garrison window (up to 9 units) and an upkeep summary; the main screen shall show a status window for the selected stack.
- **UI-04 (S)** Keyboard shortcuts shall include: F1–F9 for the Info items in menu order (UI-08), arrow and Home/End/PgUp/PgDn keys to scroll the map; on the map N next turn, Space next turn when nothing is selected, W wait, D done, C centre on unit, P switch plane, M Magic screen (then A for Alchemy), S cast spell, Q income summary, F10 save to the Continue slot; in a city B buy, C change; in combat S spell, W wait, D done; Esc closes most screens.

### 11.2 Dedicated screens

| Screen | Contents |
| --- | --- |
| City | Population row (farmers/workers/rebels), resource summary, building grid, garrison, enchantments, catchment map, build/buy/change, sell building |
| Production list | Buildable items with cost, turns and help |
| Magic | Power sliders, mana/research/skill, known wizards, overland enchantments list, Alchemy |
| Research | Up to 8 research choices with costs |
| Spellbook | Paged castable spells with cost and turns |
| Armies | All units/heroes with upkeep; hero detail; item vault and anvil |
| Item designer | Base item, bonuses, powers, name, cost |
| Diplomacy | Portrait, dialogue, action menu |
| Combat | Battlefield, unit panel, Spell, Wait, Done, Flee, Auto, Info |
| Hire offer / Merchant / Mercenary | Offer details; accept or reject |

### 11.3 Advisors (Info menu)

| Advisor | Function |
| --- | --- |
| Surveyor | Tile inspector: terrain, specials, whether a city can be founded and its max size |
| Cartographer | Full map of either plane with cities and wizards' colours |
| Apprentice | Lists all known spells |
| Historian | Power-over-time chart for all wizards |
| Astrologer | Comparison bars: army, magic and research strength per wizard |
| Chancellor | Repeat of turn events report |
| Tax Collector | Gold and food income/upkeep breakdown |
| Grand Vizier | Toggle auto city production |
| Mirror | Wizard statistics: books, retorts, fame, gold, mana, skill, known heroes |

### 11.4 Settings and persistence

- **SYS-01 (M)** Players shall save to and load from 8 named save slots; Continue shall reload the automatic Continue save (also written with F10). The Game menu shall offer Save, Load, Settings, Quit to DOS and OK.
- **SYS-02 (S)** The Settings screen shall have exactly 19 on/off options in four groups (1.31 code): Sound and Music – Sound Effects, Background Music, Event Music; Messages – City Spell Events, Overland Spell Events, Summoning Events, End of Turn Summary, Raze City, Random Events, End of Turn Wait; Combat – Strategic Combat Only, Auto Unit Information, Movement Animations; Display – Enemy Moves, Enemy Spells, Spell Book Ordering, Spell Animations, Show Node Owners, Expanding Help; plus an OK button. 1.31 bug: leaving with Esc does not write MAGIC.SET, but the toggles already apply for the rest of the session (ReMoM Settings\_Screen).
- **SYS-03 (S)** Spell casting, global enchantments and summonings shall play animations and sounds (skippable).

### 11.5 Screens, dialogs and cinematics

The UI inventory tab lists every screen with its buttons and actions, every dialog and report, and every animation; these requirements bind it.

- UI-06 (M) Every screen, button, dialog and notification in the UI inventory tab shall exist with the listed actions and hotkeys.
- UI-07 (M) The main screen unit panel shall offer Done (D), Wait (W), Patrol and one context button: Build (B, settlers or engineers), Purify (on corrupted land) or Meld (spirit on a cleared node).
- UI-08 (M) The Info menu shall list the nine advisors in this order with hotkeys F1–F9: Surveyor, Cartographer, Apprentice, Historian, Astrologer, Chancellor, Tax Collector, Grand Vizier, Mirror.
- UI-09 (M) Global enchantments, Spell of Mastery casting, summonings and new spells shall each show a full-screen announcement with the caster's portrait; city enchantments and curses a city-view animation; these obey the Messages settings.
- UI-10 (M) Cinematics: intro (logos, then intro animation, skippable), wizard conquest ("zap" of the defeated wizard by the conqueror), wizard returning (Spell of Return), Spell of Mastery win and loss, game win and game loss animations, then the score screen and Hall of Fame.
- UI-11 (S) Lair and node entry shall show a confirmation box with the guardians' picture and a text that names them (or calls them "unknown" when not scouted); clearing it shows a treasure scroll listing gold, mana, items, spell, prisoner and specials.
- UI-12 (S) Hero level-ups (human heroes) shall show a level-up dialog at the end of turn; hire, mercenary and merchant offers show modal dialogs with Hire/Accept and Reject.

### 11.6 Saves, settings file and Hall of Fame

Persistence uses eight save slots plus an automatic Continue save, and one settings file that also holds the Hall of Fame.

- SYS-04 (M) Saves shall be files SAVE1–SAVE8; the Continue save (SAVE9) shall be written automatically every 4th turn and on F10, and the Continue and Load Game menu items shall be hidden when no such save exists. The autosave is written mid-way through the turn change, so after loading it the human's units keep the moves they had left (1.31 bug, ReMoM NEXTTURN.c).
- SYS-05 (M) The settings file (MAGIC.SET) shall store the 19 toggles, the last new-game options, sound setup and the Hall of Fame (10 entries: wizard name, race, score); defaults: every toggle on except Strategic Combat Only; new game Intro, 4 opponents, Normal magic, Medium land.
- SYS-06 (M) Gold and mana reserves shall be capped at 30,000 at the end of each turn; the unit table holds at most 1,000 units and the city table 100 cities (new units are refused above 980 units, above 950 for AI and neutral units, except lair guardians and summoned demons; ReMoM Create\_Unit).
- SYS-07 (M) Time Stop shall skip every other wizard's turn processing and cost its caster 200 mana per turn (1.31; manual 150), ending when the caster's mana runs out; the turn counter still advances.
- SYS-08 (S) The Hall of Fame screen shall show each entry's score as a percentage of 8,000 and be reachable from the main menu (H) and after every finished game.

## 12. Non-functional requirements and sources

The original was single-player MS-DOS (VGA 320 × 200, mouse); a remake should keep its rules data-driven and deterministic.

- **NFR-01 (M)** Version 1 supports single-player, hotseat, and live online play with sequential or simultaneous turns, for 2 to 14 wizards per game, each human or AI. This brings LP-09 (hotseat and live online; asynchronous play stays later), LP-10, LP-11, LP-12, LP-15 and the map-size part of LP-21 into version 1. The player picks the map size in new-game setup, up to 240 × 160 per plane; the classic 60 × 40 stays the default. Decided 2026-12-02.
- **NFR-02 (M)** All units, spells, buildings, races, heroes, items and events shall be defined in data tables, not code, so values can be tuned or patched.
- **NFR-03 (M)** Random outcomes shall use a seedable RNG so saved games reproduce identically. Deliberate deviation from the original: 1.31 reseeds its RNG from the timer on every load, so reloading never repeats the same rolls (ReMoM PreInit\_Overland, LoadScr.c).
- **NFR-04 (S)** Each AI's turn shall complete in under 5 seconds on reference hardware for any version 1 setup, up to 2 × 240 × 160 with 14 wizards; the target for a classic game (2 × 60 × 40, 5 wizards) is under 1 second. Reference hardware: a 4-core laptop from 2022 with integrated graphics (architecture §14).
- **NFR-05 (S)** Saves shall be versioned and backward compatible within a major version.
- **NFR-06 (S)** Input: full mouse control, keyboard shortcuts, right-click help everywhere.
- **NFR-07 (S)** Known original bugs (e.g. stack overflow exploits, item-anvil mana exploit, AI cheats) shall be documented and decided case by case: reproduce, fix, or make optional (MOMFAQ §10.5 lists the known 1.31 bugs; ReMoM's doc/@CodeReview/Bugs-And-Quirks-Triage.md checks 491 more against the 1.31 assembly and marks each with OGBUG in the source; the gameplay ones not covered elsewhere are in §12.1).
- **NFR-08 (S)** The original's debug codes (Alt+PWR on the Magic screen: 10,000 mana and 100 skill for all; Alt+RVL: reveal map; Alt+P: reroll AI personalities) and the ITEMMAKE utility for the 250 predefined treasure items shall be decided on as optional tools.

### 12.1 Known 1.31 bugs found in ReMoM

These original behaviours are confirmed against the 1.31 code in ReMoM and are not stated in any requirement above. Under NFR-07 each needs a decision (reproduce, fix or make optional); the default for a faithful remake is reproduce.

| ID | Area | 1.31 behaviour | ReMoM location |
| --- | --- | --- | --- |
| BUG-01 | Combat | Crusade's +1 level is counted twice for the combat hit points of normal living units | COMBINIT.c (OGBUG at hit-point level calc) |
| BUG-02 | Combat | Chaos Channels demon skin gives +6 defence in combat instead of +3 (mutations applied twice) | COMBINIT.c, Battle\_Unit\_Regular\_Stats |
| BUG-03 | Combat | A combat Dispel Magic or Disenchant removes stat bonuses but the unit keeps the granted abilities (True Sight, Invulnerability, Wraith Form, Guardian Wind, Magic Immunity, Immolation, Eldritch Weapon, Flight, Water Walking) for the rest of the battle | COMBINIT.c |
| BUG-04 | Combat | Resistance is not clamped at 0 in combat (Mind Storm, Black Prayer, Darkness, Mind Twist) | Triage #91 |
| BUG-05 | Combat | Weakness never reduces thrown attacks | Triage #85 |
| BUG-06 | Combat | Life Drain cast by a wizard adds 3 × the drained hits to casting skill points, not to mana | Spells133.c Apply\_Life\_Drain |
| BUG-07 | Combat | Mass Healing is refused while True Light is active (shared combat-enchantment slot) | CMBMAGIC.c Do\_Legal\_Spell\_Check |
| BUG-08 | Combat | A human Warp Creature on a unit that already has all three warps hangs the game if the unit fails to resist | Spells133.c Apply\_Warp\_Creature |
| BUG-09 | Combat | Wrack deals k × k damage to a unit with k failing figures | Spells133.c |
| BUG-10 | Combat | Call Lightning bolts take their damage from Wall of Stone's spell record, and bolts can be lost when the battle list holds many dead or friendly units | Spells133.c |
| BUG-11 | Combat | A Wall of Fire cast during a battle cannot be dispelled in that battle | Spells133.c |
| BUG-12 | Combat | When the AI defends, combat-turn start runs twice before the human's first move, so per-turn effects and the turn counter run once extra | Combat.c Combat\_Screen, Begin\_Combat\_Turn |
| BUG-13 | Overland | Drain Power removes 10–200 mana (sum of ten 1d20, capped at the target's reserve), not 50–150 | Spells130.c Apply\_Drain\_Power |
| BUG-14 | Overland | Subversion (−25 to every other wizard's relation with the target) also lowers an AI caster's own relation | Spells130.c Apply\_Subversion |
| BUG-15 | Cities | Collateral damage (Earthquake, Chaos Rift and similar) destroys any outpost it hits, and can list an already-removed building again | City\_ovr55.c Apply\_Damage\_To\_City |
| BUG-16 | Diplomacy | The AI accepts every spell exchange it lists (its acceptance roll is never read) | Triage #47 (DIPLOMAC.c) |
| BUG-17 | Diplomacy | Gold the AI pays after a threat is created from nothing; its own gold is not reduced | Triage #49 (DIPLOMAC.c) |
| BUG-18 | Items | The forge never offers Merging (ITEMPOW needs 22 Nature books); prefab items can still carry it | ItemMake.c |

Triage numbers refer to ReMoM doc/@CodeReview/Bugs-And-Quirks-Triage.md; rows citing a source file were also read in the ReMoM code (main branch, 30 Nov 2026).

**Open questions**

Source rule (decided 2026-12-02): where sources disagree, ReMoM's code and data dumps win over the manual, strategy guides and wikis, because ReMoM is translated from the 1.31 executable. A real 1.31 game is checked only when a value looks wrong.

- Resolved 2026-12-02: multiplayer is in version 1 (see NFR-01). Free map size is in too; auto-build queues remain Later planned.
- Resolved 2026-12-02: casting and research costs for all spells come from ReMoM's SPELLDAT dump (doc/spell\_data\_table.json in the ReMoM repo), e.g. Storm Giant 500 to cast and 1,200 to research, Suppress Magic 1,250 and 5,000.
- Resolved 2026-12-02: hero races, costs and upkeep (which set each hero's fame threshold and fee) come from the hero rows of ReMoM's unit table (MoM/src/UNITTYPE.c).
- Per-point costs of item attribute bonuses and power costs (ITEMPOW data file); only the base item costs and the spell-charge formula are sourced. Still open: ReMoM loads these from ITEMPOW.LBX at runtime, so they are not in its repo; read them from ITEMPOW.LBX of a 1.31 copy with an LBX tool.
- Flight rarity in 1.31 (Spellbook: common; MOMFAQ change list: uncommon). Settle from ReMoM's SPELLDAT dump under the source rule.
- Source conflicts to decide: neutral city population (code 1 higher than LP 75 for the 1d4 case) and growth cap (code: absolute 2 × (d + 1); LP: initial + 2 × (d + 1)); outpost start (code and LP: 3 houses; manual implies 1); score per defeated wizard (code 50, MOMFAQ 200); starting units (code: Spearmen + Swordsmen, no Settlers) — decided 2026-12-02: the code values apply under the source rule.
- AI mana base on Impossible (MOMFAQ: about 20–30) was not found in the code read; AI overland spell choice (AISPELL.c) is only summarised. Both are to be taken from ReMoM's code under the source rule.
- Some Spell reference effects are qualitative where the manual's exact number was not re-read (e.g. High Prayer, Black Prayer, Cursed Lands, Drain Power, Cruel Unminding, Word of Death, Mana Leak, Magic Vortex, Warp Lightning, Nature's Wrath, Entangle, Blur, Vertigo).

**Resolved in this pass** (from the ReMoM reconstruction of the 1.31 program, MOMFAQ and the LP mechanics notes)

- Map 60 × 40 per plane; 6 Towers of Wizardry; battlefield 21 × 22 cells (WLD-22, WLD-26, CMB-20).
- Main menu has Hall of Fame; Hall of Fame holds 10 entries (SET-01, SYS-05).
- Ultra-Elite and Champion come only from Warlord and Crusade levels; normal XP stops at 120; 2 XP per enemy killed per battle (UNT-04, CMB-26).
- Ranged penalty −10% per full 3 cells, so MOMFAQ's 3–5 / 6+ bands are right (CMB-23).
- Myrran fortress +5 power (MOMFAQ manual corrections).
- Hero fee = cost + level × cost / 4; offer chances and eligibility (HER-08 – HER-10).
- Node counts, aura sizes and power; guardian budgets; full lair treasure tables (WLD-24, WLD-32 – WLD-38).
- Donation 105–600 gold; Piracy 30–50%; event trigger chance and turn limits (EVT-03 – EVT-07).
- AI difficulty multipliers and upkeep discounts (AI-09, AI-10).
- Settings list is 19 toggles (SYS-02).

**Reconciled with ReMoM (1 Dec 2026; second full pass 2 Dec 2026).** The spec was checked against the ReMoM source (github.com/jbalcomb/ReMoM, main branch, 30 Nov 2026; a C rebuild of the 1.31 program) and cross-checked online. Changed: SET-15 starting units and AI starting gold; CTY-01 city spacing (4 squares); CTY-15 sell value (one third); ECO-07 and the Myrran row (+5 power is for a fortress on Myrror); ECO-08 starting power split; ECO-13 gold and mana shortfalls; WLD-13 node melding (25% only against a Guardian Spirit); CMB-04 flee rules; CMB-07 two melee quirks; MAG-18 Spell of Mastery research discount; DIP-09 elimination when skill is below 40; DIP-10 conquest loot and relations; SYS-04 autosave quirk. Confirmed unchanged: map 60 × 40, max city size 25, 6 heroes, stacks of 9, 8 research choices, 8 save slots, 4 vault slots, 100-city cap, starting gold formula, rush-buy multipliers, 50-turn combat limit, calendar from 1400, tax and unrest steps, food sold 2:1, starting skill 2 per book, Alchemy 2:1 / 1:1, Archmage, Mana Focusing, Sage Master and Conjurer bonuses, casting-cost and research reductions, node power formula, combat distance multipliers, ranged penalty, garrison unrest 1 per 2 units, fame upkeep reduction. Not checkable in ReMoM's code: terrain movement costs, unit stats and spell costs, which live in the game's data files. Second full pass (2 Dec 2026): all tabs re-checked against the code; about 40 claims confirmed, 25 corrected and 21 completed, each change citing its ReMoM function. Corrected: SET-06 custom wizards from Easy; SET-11 starting spells (books − 1 commons); ECO-10 skill thresholds; CTY-03 and the maximum-population formula (half the catchment food); CTY-07, CTY-08, CTY-18 and the unrest text; UNT-05 Animists' healing (1/6); HER-01 offers up to Champion; hero random picks and Caster values; race Cannot-build lists and the availability matrix (25 cells); Wizards' Guild (+3 power), Prosperity (+100%), Chaos Surge, Evil Presence, Warp Node and the moon events; EVT-06 Plague and the event end chances; outposts (Iron and Silver +5, multiplier for every outpost); DIP-14 peace 8–13 turns; AI-05 Chaotic war chance; DIP-16 war check. Added 1.31 bugs marked OGBUG in ReMoM to SET-08, CTY-02, WLD-10, WLD-40, UNT-13, UNT-14, HER-10, HER-11, AI-03, AI-09, MAG-15, CMB-12 and the outpost and peace rows. Not in code (data files): unit, hero and creature stats; spell costs, upkeep and research costs; building costs, upkeep and prerequisites; terrain movement costs; the racial unrest table; item power costs.

- Still to verify in a real 1.31 game: whether heroes leave when gold runs out (the manual and Fandom say yes; ReMoM's shortfall code skips them), the mana-shortfall order (ReMoM: random; no online source), AI starting gold of 150 (code only), and three points where ReMoM is inconsistent or unmarked: which guild gives +3 power (City\_Mana\_Production tests the Animists' Guild, the power breakdown the Alchemists' Guild), Stream of Life and Gaia's Blessing unrest relief (City\_Rebel\_Count reads player globals at city-enchantment indices), and which global gives new units Chaos Channels (Create\_Unit tests Chaos Surge; the manual says Doom Mastery). Added in the third pass: Unit\_Mana\_Upkeep adds table upkeep when (unit type AND 0x22) = 0, a bit test rather than a check for Torin, which as written would charge mana to many non-fantastic types; ReMoM leaves it as a TODO, so Torin's and normal units' mana upkeep should be checked in a real 1.31 game. The Spell of Mastery fortress glow and the casting notice (MAG-18), and the costs of Spell of Return and Spell of Mastery, are not in the code read (costs sit in SPELLDAT): unverified.

### Sources

- [Master of Magic manual, revised edition (MicroProse 1994)](https://magmap.sourceforge.net/data/mommanual.pdf), all three parts read, incl. appendix tables A–N
- [Master of Magic Spellbook supplement](https://www.bestoldgames.net/download/games/master-of-magic/master-of-magic-misc.pdf) (spell costs and upkeep, v1.0)
- [MOMFAQ v2.3 (1995, covers v1.31)](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT): 1.31 change list, hero list, scoring, combat tables
- [ManualMachine copy of the original manual](https://manualmachine.com/gamespc/masterofmagic/1118760-user-manual)
- StrategyWiki: [Buildings](https://strategywiki.org/wiki/Master_of_Magic/Buildings) · [Abilities (retorts)](https://strategywiki.org/wiki/Master_of_Magic/Abilities) · [Starting a game](https://strategywiki.org/wiki/Master_of_Magic/Starting_a_game) · [Basic concepts](https://strategywiki.org/wiki/Master_of_Magic/Basic_concepts) · [Magic](https://strategywiki.org/wiki/Master_of_Magic/Magic) · [Heroes](https://strategywiki.org/wiki/Master_of_Magic/Heroes) · [Klackon](https://strategywiki.org/wiki/Master_of_Magic/Klackon) · [Your wizard](https://strategywiki.org/wiki/Master_of_Magic/Your_wizard) · [Table of Contents](https://strategywiki.org/wiki/Master_of_Magic/Table_of_Contents)
- Master of Magic Wiki (Fandom): [Archmage](https://masterofmagic.fandom.com/wiki/Archmage) · [Artificer](https://masterofmagic.fandom.com/wiki/Artificer) · [Channeler](https://masterofmagic.fandom.com/wiki/Channeler) · [Conjurer](https://masterofmagic.fandom.com/wiki/Conjurer) · [Famous](https://masterofmagic.fandom.com/wiki/Famous) · [Mana Focusing](https://masterofmagic.fandom.com/wiki/Mana_Focusing) · [Sage Master](https://masterofmagic.fandom.com/wiki/Sage_Master) · [Runemaster](https://masterofmagic.fandom.com/wiki/Runemaster) · [Casting Cost](https://masterofmagic.fandom.com/wiki/Casting_Cost) · [Spell Casting Skill](https://masterofmagic.fandom.com/wiki/Spell_Casting_Skill) · [Fame](https://masterofmagic.fandom.com/wiki/Fame) · [Spell of Return](https://masterofmagic.fandom.com/wiki/Spell_of_Return) · [Crafting](https://masterofmagic.fandom.com/wiki/Crafting) · [Maximum Population](https://masterofmagic.fandom.com/wiki/Maximum_Population) · [Tax Rate](https://masterofmagic.fandom.com/wiki/Tax_Rate) · [Barbarians](https://masterofmagic.fandom.com/wiki/Barbarian) · [Trolls](https://masterofmagic.fandom.com/wiki/Trolls) · [Fire Bolt](https://masterofmagic.fandom.com/wiki/Fire_Bolt) · [Chaos Surge](https://masterofmagic.fandom.com/wiki/Chaos_Surge) · [Time Stop](https://masterofmagic.fandom.com/wiki/Time_Stop)
- [Apolyton: MoM city unrest](https://apolyton.net/forum/other-games/other-games-aa/129756-mom-city-unrest) (tax and racial unrest tables)
- [GOG forum: hotkeys](https://www.gog.com/forum/master_of_magic/hotkeys)
- [Master of Magic – Wikipedia](https://en.wikipedia.org/wiki/Master_of_Magic)

Added in the second extension pass (all opened):

- ReMoM, a C reconstruction of the 1.31 program: [repository](https://github.com/jbalcomb/ReMoM), [MAPGEN.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MAPGEN.c), [Lair.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Lair.c), [AIDATA.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AIDATA.c), [AIDUDES.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AIDUDES.c), [NEXTTURN.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/NEXTTURN.c), [EVENTS.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/EVENTS.c), [HIRE.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/HIRE.c), [CITYCALC.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/CITYCALC.c), [Combat.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Combat.c), [Combat.h](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Combat.h), [SCORE.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/SCORE.c), [MainMenu.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MainMenu.c), [MainScr.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MainScr.c), [Settings.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Settings.c), [AdvsrScr.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AdvsrScr.c), [INITGAME.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/INITGAME.c), [ItemMake.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/ItemMake.c), [CONQUEST.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/CONQUEST.c), [MOM\_DAT.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoX/src/MOM_DAT.c), [MOX\_DEF.h](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoX/src/MOX_DEF.h), [MOX\_BASE.h](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoX/src/MOX_BASE.h)
- Let's Play Archive, Master of Magic by nweismuller, mechanics corner: [75 Map generation and neutral towns](https://lparchive.org/Master-of-Magic/Update%2075/), [76 Outpost growth](https://lparchive.org/Master-of-Magic/Update%2076/), [77 Wizard personalities and objectives](https://lparchive.org/Master-of-Magic/Update%2077/), [78 Ranged magical attacks](https://lparchive.org/Master-of-Magic/Update%2078/), [79 Wizard attitudes and diplomacy](https://lparchive.org/Master-of-Magic/Update%2079/), [index](https://lparchive.org/Master-of-Magic/)
- [MOMFAQ v2.3](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT) §10.7–10.17 re-read (score, AI advantages, diplomacy, hero list, manual corrections)
- [Master of Magic manual (Matrix Games copy)](https://ftp.matrixgames.com/pub/MasterOfMagicClassic/manual.pdf), main menu section
- StrategyWiki: [Table of Contents](https://strategywiki.org/wiki/Master_of_Magic/Table_of_Contents), [Magic](https://strategywiki.org/wiki/Master_of_Magic/Magic)
- [OpenMoM spells.yaml](https://raw.githubusercontent.com/Jakz/openmom/master/data/yaml/spells.yaml) (partial spell data; not used for values)

Not reachable this pass: every masterofmagic.fandom.com page (including Node, Race, Experience, List of Spells), StrategyWiki Wizards and Spells, GameFAQs, NamuWiki.

Claims were checked against these sources; items still unverified are listed under Open questions. Several Fandom pages (Race, Unrest, Experience, Node, Random Events, Heroes, Myrran, Node Mastery, Divine Power, Charismatic, Alchemy) could not be loaded and should be read before implementation.

## 13. Revision notes

Third review pass against ReMoM (github.com/jbalcomb/ReMoM, main branch, read 2 Dec 2026). Earlier passes are summarised under Open questions ("Reconciled with ReMoM").

- **Corrected.** WLD-14 node auras give realm creatures +2 (not +1) to melee, ranged, defence and resistance, and the 50-point fizzle applies only in battles on the node square itself (Battle\_Unit\_Special\_Stats, CMBMAGIC.c).
- **Corrected.** CMB-02: 1.31 has no pre-battle Manual / Auto choice; the human's battles use the tactical screen unless Strategic Combat Only is on, and AI-versus-AI battles are always strategic (Combat, Strategic\_Combat).
- **Corrected.** CMB-04 survivor placement: attackers return to their starting square, defenders scatter to adjacent squares or are lost (Retreat\_From\_Combat).
- **Corrected.** CMB-06 and CMB-24: a ranged attack ends movement by removing 10 points, so faster shooters can fire again (Battle\_Unit\_Attack).
- **Corrected.** MAG-18: rivals do not declare war automatically on a Spell of Mastery caster; relations drop 25 per turn and the intended 10% war roll never fires (Change\_Relations\_For\_Enchantments, Change\_Relations).
- **Corrected.** AI-03, the Buildings & formulas upkeep row and the Units & races upkeep note: AI unit gold upkeep is −25% on Hard and −50% on Impossible only; Spearmen and Dwarven Swordsmen pay no gold (Unit\_Gold\_Upkeep, Patch\_Units\_Upkeep\_And\_Sound).
- **Corrected.** UNT-04: heroes also gain 1 XP per turn; Armsmaster XP added (Do\_All\_Units\_XP\_Check). UNT-12 aligned with UNT-13 on Myrran mercenaries.
- **Added.** ECO-15 unit gold and mana upkeep rules; CMB-30 strategic combat formula; CMB-31 capture of an empty city without battle; the anvil mana-profit bug in ITM-05.
- **Tidied.** SET-16, UI-05, ITM-06, DIP-12 and NFR-08 had been left appended to other requirements by an interrupted edit; each is now its own item.
- **Unverified.** Unit\_Mana\_Upkeep's Torin test, the Spell of Mastery glow and notice, and spell, unit, building and terrain data held in the game's data files (see Open questions).
