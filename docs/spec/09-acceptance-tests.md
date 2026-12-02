# Acceptance tests

At least one test per must-have (M) requirement; each names its requirement IDs, the starting state, the steps and the pass condition. Tests use a seeded RNG (NFR-03) and a debug console to set state where needed; values come from the requirement text and the reference tabs.

## Setup and world

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-SET-01 | SET-01 | Fresh install, no saves | Start game | Menu shows New Game, Hall of Fame, Quit to DOS; Continue and Load Game hidden |
| AT-SET-02 | SET-01 | One save exists | Start game; press C, L, N, H, Q in turn | Each hotkey opens its item |
| AT-SET-03 | SET-02 | New game screen | Pick each difficulty, start | Starting gold 125 / 100 / 75 / 50 / 25 |
| AT-SET-04 | SET-03 | New game screen | Set 1, then 4 opponents; start | 1 and 4 AI wizards exist |
| AT-SET-05 | SET-04, WLD-22 | Seed fixed | Generate Small, Medium, Large | Land share about 15% / 20% / 30% of 2,400 squares per plane |
| AT-SET-06 | SET-05 | Same seed, a node of power 6 melded | Weak, Normal, Powerful | Node power 3 / 6 / 9 per turn |
| AT-SET-07 | SET-06 | Difficulty Intro, then Easy | Open wizard select | Custom is unavailable on Intro; on Easy it is available |
| AT-SET-08 | SET-07 | Custom wizard | Pick portrait, type 11 characters | 14 portraits offered; name stops at 10 characters |
| AT-SET-09 | SET-08 | Custom wizard | Spend picks | Exactly 11 picks; books cost 1, retorts 1–3; OK disabled until 0 left |
| AT-SET-10 | SET-09 | Custom wizard with 1 Life book | Try to add a Death book | Refused |
| AT-SET-11 | SET-10, MAG-02 | 1 Nature book, then 10 | Count researchable Nature spells | 3 common + 1 uncommon; with 10 books all 40 |
| AT-SET-12 | SET-11 | 4 Chaos books | Reach starting spells | 3 common picks (books − 1); no uncommon, rare or very rare picks |
| AT-SET-13 | SET-12 | 3 Death books | Open retorts | Infernal Power greyed; at 4 books it is selectable |
| AT-SET-14 | SET-16 | 6 books, with and without Archmage | Start game | Casting skill 12 and 22 |
| AT-SET-15 | SET-13 | No Myrran, then Myrran | Open race screen | Only 9 Arcanus races; with Myrran also 5 Myrror races |
| AT-SET-16 | SET-14 | Player takes Red | Start 4-opponent game | AIs use the 4 other colours |
| AT-SET-17 | SET-15, WLD-27 | Any new game | Inspect capital | Fortress, population 4, Barracks, Smithy, Builders' Hall, 2 units |
| AT-WLD-01 | WLD-01, WLD-24 | New game | Count nodes and power | 16 Arcanus nodes 5–10, 14 Myrror nodes 10–20 |
| AT-WLD-02 | WLD-02 | Unit at x = 59 | Move east; then move north at y = 0 | Wraps to x = 0; northward move blocked |
| AT-WLD-03 | WLD-03 | Unit on a cleared tower | Press Plane, move through tower | View switches; unit appears on the same x/y on the other plane |
| AT-WLD-04 | WLD-04 | New game | Inspect map | Unexplored squares black; explored but unseen squares show last-seen terrain only |
| AT-WLD-05 | WLD-06 | Unit on grassland, forest, mountain | Read movement cost | 1 / 2 / 3 MP; Forester pays 1 in forest |
| AT-WLD-06 | WLD-07 | Road on hills; enchanted road | Move | 1/2 MP; enchanted road 0 MP |
| AT-WLD-07 | WLD-09, WLD-10 | City with Gems in catchment | Read gold; build Miners' Guild | +5 gold, then +7 (50% more, rounded down) |
| AT-WLD-08 | WLD-11 | Same node on Myrror vs Arcanus | Compare power | Myrror node power range is double |
| AT-WLD-09 | WLD-12 | Cleared node, Magic Spirit adjacent | Move in, press Meld | Node owned; power added next turn |
| AT-WLD-10 | WLD-13 | Rival-owned node, guards beaten | Meld 100 times (reload) | About 25% success if the node was melded by a Guardian Spirit, otherwise always |
| AT-WLD-11 | WLD-16, WLD-17 | Stack next to a lair | Move onto it | Warning names guardians; No cancels, Yes starts combat |
| AT-WLD-12 | WLD-18, WLD-36 | Lair cleared | Read treasure scroll | Rewards match the stored record; no reward when value < 50 |
| AT-WLD-13 | WLD-19, WLD-26 | New game | List towers | 6 towers, same x/y on both planes, ≥ 4 from nodes |
| AT-WLD-14 | WLD-20, WLD-28 | New game | List neutral cities | ≤ 15 per plane, ≥ 4 squares from other sites, population per formula |
| AT-WLD-15 | WLD-23 | Debug log on | Generate a world | Steps run in the stated order |
| AT-WLD-16 | WLD-27 | 4 opponents | Measure capital distances | ≥ 10 squares between capitals on the same plane |
| AT-WLD-17 | WLD-30 | 100 generated worlds | Count specials per terrain | Shares within 3 points of the World & encounters tables |
| AT-WLD-18 | WLD-32 | New game | Count encounter records | 12 tower, 30 node, 25 strong, 32 weak |
| AT-WLD-19 | WLD-33 | Seeded budgets at Normal | Recompute budgets | Equal to formula × 75% |
| AT-WLD-20 | WLD-34 | 50 temples generated | Tally guardian realms | Only Death or Life, about 3:1 |
| AT-WLD-21 | WLD-35 | Lair with budget 600 | Inspect guardians | ≤ 9 units, first group ≤ 8, costs fit the budget |
| AT-WLD-22 | WLD-37 | Lair holding a book reward, Life wizard | Clear it | Book of the lair realm (never Death), no gold or items |
| AT-WLD-23 | WLD-38 | Stack of 9 or 6 heroes held | Clear a prisoner lair | No hero joins |
| AT-WLD-24 | WLD-39, WLD-40 | Normal, turn 60, neutral city with 6 units next to player city | Set raider accumulator 29; end turn until spawn | Raiders = 6 × 2 / 6 = 2, Regular, next to the neutral city; 0 garrison removed |
| AT-WLD-25 | WLD-41, WLD-42 | Normal, turn 49 then 50, Nature lair on player continent | Set monster accumulator to 39 at the end of turn 49, and again at the end of turn 50 | Turn 49: accumulator resets, no spawn; turn 50: stack next to the lair with budget (1d3 + 1d3) × 50 / 5 |

## Turn, economy and cities

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-TRN-01 | TRN-01 | New game | End 13 turns | Date reads January 1400, then February 1401 |
| AT-TRN-02 | TRN-02 | Engineer ordered to build road over 3 turns | End turns | Engineer keeps working without input; skipped by unit cycle |
| AT-TRN-03 | TRN-03 | Building completes this turn | End turn | Chancellor report lists it |
| AT-ECO-01 | ECO-01 | City pop 6, no rebels, tax 1, Marketplace | Read gold | 6 × 1 × 1.5 = 9 plus trade and specials |
| AT-ECO-02 | ECO-02 | Any city | Set tax 0 → 3 | Steps of 0.5; unrest 0/10/20/30/45/60/75% |
| AT-ECO-03 | ECO-03 | Building upkeep 5, unit upkeep 3 | End turn | Gold falls by 8 plus other upkeep |
| AT-ECO-04 | ECO-04, CTY-13 | Item cost 100, 0 / 30 / 60 invested | Read buy price | About 400 / 210 / 80 |
| AT-ECO-05 | ECO-05 | Pop 4, 2 farmers, 2 normal units | Read food | 4 produced − 4 citizens − 2 units = −2 |
| AT-ECO-06 | ECO-06 | Food deficit | End turns | Population shrinks (growth = deficit × 5) or units starve |
| AT-ECO-07 | ECO-07 | 5 books, Shrine | Read power | 5 from fortress + 1 Shrine + nodes |
| AT-ECO-08 | ECO-08 | Magic screen | Lock Research, move Mana | Skill changes, Research stays |
| AT-ECO-09 | ECO-09 | 50 power all to mana | End turn | Reserve +50 minus upkeep |
| AT-ECO-10 | ECO-10 | Skill 10 | At 110 points invest 1, then 21 more, then 1 | Skill 11 at 111 points, still 11 at 132, 12 at 133 |
| AT-ECO-11 | ECO-11 | Library and Sage hero level 2 | Read research | +2 and +6 added |
| AT-ECO-12 | ECO-12 | No Alchemy, then Alchemy | Convert 100 gold | 50 mana, then 100 |
| AT-ECO-13 | ECO-13 | Gold 0, upkeep 10 | End turn | Newest normal units disbanded until upkeep is covered; no building sold; heroes, summons and ships kept; losses reported |
| AT-ECO-14 | ITM-07 | Fame 50, gold 5,000 | Run 1,000 seeded turns | Merchant offers on about 4% of turns; price 3 × value |
| AT-CTY-01 | CTY-01 | Settlers 3 squares from a city | Press Build | Refused; at 4 squares an outpost of the settlers' race is founded |
| AT-CTY-02 | CTY-02 | New outpost | End turns | Houses change by growth and shrink rolls; at 10 it becomes pop 1 |
| AT-CTY-03 | CTY-03 | City on grassland | Read max size | Half the catchment food per formula, ≤ 25 |
| AT-CTY-04 | CTY-04 | Pop 5, max 15, Barbarians, Granary | Read growth | ((15 − 5 + 1) / 2 + 2 + 2) × 10 = 90 per turn |
| AT-CTY-05 | CTY-05 | Pop 3 city | Complete Settlers | Population 2 |
| AT-CTY-06 | CTY-06 | Pop 4 needs 2 farmers | Drag farmers to 1 | Refused at minimum |
| AT-CTY-07 | CTY-07 | Halfling city under Dark Elf capital, tax 1.5 | Read rebels | 30% + 20% racial = 50% of population |
| AT-CTY-08 | CTY-08 | Same city | Add Shrine, 2 units | Rebels −1 −1 |
| AT-CTY-09 | CTY-10 | 3 Dwarf workers, Sawmill | Read production | 9 × 1.25 plus farmer share |
| AT-CTY-10 | CTY-11 | City | Choose Housing, then Trade Goods | Growth bonus; then production turned to gold |
| AT-CTY-11 | CTY-12 | Inland city | Open build list | No Shipwrights' Guild |
| AT-CTY-12 | CTY-15 | City with 2 buildings | Sell one, try second | First sold for one third of its cost (City Walls one sixth); second refused this turn |
| AT-CTY-13 | CTY-16 | Klackon city | Open build list | No Temple, Sages' Guild etc. per matrix |
| AT-CTY-14 | CTY-17 | One city per race | Compare growth, power, units | Match the Races table |
| AT-CTY-15 | CTY-18 | Enemy city defenders beaten | Choose occupy, then raze (reload) | Gold share gained; raze removes city and costs fame |
| AT-CTY-16 | CTY-19 | Rival capital taken | Inspect | Fortress gone; rival banished |

## Units, heroes and items

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-UNT-01 | UNT-01, NFR-02 | Unit data loaded | Compare every unit with the Units & races tab | All stats equal |
| AT-UNT-02 | UNT-02 | Enchanted veteran unit | Right-click it | Window shows stats, enchantments, XP, abilities with help |
| AT-UNT-03 | UNT-03 | Alchemists' Guild city on mithril | Build Swordsmen | Mithril weapons: stat bonus shown |
| AT-UNT-04 | UNT-04 | Normal unit with 119 XP | End turn; then give Warlord and Crusade | Elite at 120; XP stops at 120; level shows Champion with both |
| AT-UNT-05 | UNT-05 | Unit at half hits in field, city, Animists' city, with Healer | End turn | Heals 5% / 10% / 1/6 / +20% of max hits |
| AT-UNT-06 | UNT-06 | First Strike on a unit, an item and a spell | Fight each | Same rule code path, same outcome |
| AT-UNT-07 | UNT-07 | Selected stack | Use Move, Go To, Patrol, Wait, Done, Sentry, Build Road, Purify, Meld, Build, Disband | Each order is accepted and executed |
| AT-UNT-08 | UNT-08 | Stack next to enemy stack, city, node, lair | Move into each | Combat starts (sites after confirmation) |
| AT-UNT-09 | UNT-09 | Trireme with 2 land units | Sail to another shore, unload | Units carried; third unit refused |
| AT-UNT-10 | UNT-10 | Summoning Circle moved to city B | Cast Hell Hounds | Hounds appear in city B |
| AT-UNT-11 | UNT-11 | Summoned Hell Hounds | End turn, win battles | Mana upkeep 1, no gold or food; no XP gained |
| AT-UNT-12 | UNT-13 | Fame 0, turn 29 then 31 | Force mercenary roll | None on turn 29; offer possible on turn 31 at Regular level, 1 unit |
| AT-UNT-13 | UNT-14 | Offer of 2 Veteran units cost 40 | Read price; then with Charismatic | 40 × 5 / 2 × 2 = 200; 100 with Charismatic |
| AT-HER-01 | HER-01, HER-08 | Fame 0, 0 heroes, no Famous | Run 1,000 seeded turns | Hero offers on about 3% of turns |
| AT-HER-02 | HER-01 | 6 heroes | Force hero roll | No offer |
| AT-HER-03 | HER-02, HER-11 | Summon Hero known | Cast it | A random hero from the first 24 types joins at no cost |
| AT-HER-04 | HER-03 | Data loaded | Count hero types | 35; Torin only via Incarnation |
| AT-HER-05 | HER-04 | Hire Spyder | Inspect | Leadership and Legendary plus 1 random ability |
| AT-HER-06 | HER-05 | Hero with 199 XP | End turn | Level Champion at 200; level-up dialog |
| AT-HER-07 | HER-06 | Hero with items dies in battle | Win battle with other units; lose one by Disintegrate | Items go to the winner; disintegrated hero's items destroyed |
| AT-HER-08 | HER-09 | Fame 39 then 40; no Life book | Force champion pool | Champions needing more fame excluded; Elana and Roland never offered |
| AT-HER-09 | HER-10 | Hero cost 100 at level 2, gold 140 | Force offer | Offer skipped (fee 150), hero gains a level for later |
| AT-ITM-01 | ITM-01 | Warrior hero and mage hero | Open item slots | Warrior: weapon, armour, jewelry; mage: staff/wand, 2 jewelry |
| AT-ITM-02 | ITM-02, ITM-03 | Create Artifact known, Artificer | Design sword +3 attack with Flaming | Cost = (100 + bonus costs + 300) × 50% |
| AT-ITM-03 | ITM-03 | Enchant Item | Open powers list | Only powers costing ≤ 200 offered; max 4 powers |
| AT-ITM-04 | ITM-04 | Lair with item reward | Clear it | Item placed in the vault or equipped |
| AT-ITM-05 | ITM-05 | 4 items in vault | Win a fifth item; break one on the anvil | Must discard or equip; anvil returns 50% value as mana |
| AT-ITM-06 | ITM-06 | Wand with 2 Fire Bolt charges | Cast it 3 times in one battle | Two casts allowed, no wizard mana used |

## Magic

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-MAG-01 | MAG-01 | Spell data loaded | Count spells per realm and rarity | 10 per rarity in each book realm; 14 Arcane |
| AT-MAG-02 | MAG-02 | 2 Sorcery books | List researchable Sorcery spells | 5 common, 2 uncommon, 1 rare |
| AT-MAG-03 | MAG-03 | Spell data loaded | Compare each spell with the Spell reference tab | Realm, rarity, type, cost and upkeep equal |
| AT-MAG-04 | MAG-04 | Research finished | Open Research screen | At most 8 choices, lowest rarity first |
| AT-MAG-05 | MAG-05 | Research of Fire Bolt complete | End turn | Spell added to spellbook; new pick offered |
| AT-MAG-06 | MAG-06 | Lair with spell reward; spell trade | Clear lair; trade | Spells added without research |
| AT-MAG-07 | MAG-07 | 9 Chaos books, Chaos Mastery | Read a Chaos spell's research cost and casting cost | Casting cost −(20 + 15)%; research faster by the stated bonuses |
| AT-MAG-08 | MAG-08 | Several known spells | Open Spells | Spellbook pages by category with cost and turns |
| AT-MAG-09 | MAG-09 | Skill 20, spell cost 50 | Cast overland | Takes 3 turns; cancel refunds nothing further |
| AT-MAG-10 | MAG-10 | Wall of Fire ready | Target an enemy city | Refused; own city accepted |
| AT-MAG-11 | MAG-11 | Battle 8 squares from fortress, Fire Bolt 10 | Cast | Costs 15 mana; with Channeler 10 |
| AT-MAG-12 | MAG-12 | 8 Life books | Read Holy Armor cost | 10% cheaper |
| AT-MAG-13 | MAG-13, DIP-08 | Wizard banished | Open Spells | Only Spell of Return castable |
| AT-MAG-14 | MAG-14 | Own city enchantment active | Magic screen, cancel it | Upkeep stops next turn |
| AT-MAG-15 | MAG-15 | Enemy enchantment cost 100, dispel 100 | Cast 1,000 times (reload) | About 50% removed; with Archmage target 33% |
| AT-MAG-16 | MAG-18 | Spell of Mastery researched | Start casting | Notice to all; each rival's relation with the caster drops 25 per turn, with no automatic war (MAG-18); cost 5,000 |
| AT-MAG-17 | MAG-19, WIN-02 | Spell of Mastery 1 turn from done | End turn | Rivals banished, victory sequence plays |

## Combat

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-CMB-01 | CMB-01, CMB-20 | Attack a walled city on hills | Enter combat | 21 × 22 grid, hills terrain, 4 × 4 city area with walls |
| AT-CMB-02 | CMB-02 | Human attacks an enemy stack | Fight once with Strategic Combat Only off and press Auto; then turn the setting on and attack again | No pre-battle choice appears; the tactical screen opens and AI controls the human side until toggled; with the setting on, the battle resolves without the tactical screen (CMB-30) |
| AT-CMB-03 | CMB-03, CMB-28 | Two immobile sides | Pass 51 turns | Battle ends; defender wins |
| AT-CMB-04 | CMB-04 | Normal difficulty, 9 units flee | Flee 100 times (reload) | About 50% of normal units lost; on Easy none |
| AT-CMB-05 | CMB-05 | Battle won | Read results | Losses, fame, gold, XP listed |
| AT-CMB-06 | CMB-06 | Unit with 2 MP | Attack | Half movement used; caster hero uses all |
| AT-CMB-07 | CMB-07, CMB-22 | Seeded RNG; 6 figures of 3 attack vs 2 defence | Run 10,000 melee rounds | Hit rate 30%, block rate 30% within 1% |
| AT-CMB-08 | CMB-08 | Attacker with First Strike; then defender with Negate First Strike | Melee | Attacker damage applied first; negated in second case |
| AT-CMB-09 | CMB-09, CMB-23 | Bowmen vs target at 2, 5, 6 cells | Shoot 10,000 times each | 30%, 20%, 10% hit rates; Long Range at 6 cells 20% |
| AT-CMB-10 | CMB-24 | Normal magic shooters; Djinn with 10 mana | Fire until empty | 4 shots; Djinn 3 shots (9 mana) |
| AT-CMB-11 | CMB-10 | Basilisk attacks | Melee | Stoning gaze resolves before melee damage |
| AT-CMB-12 | CMB-11, CMB-25 | Target resistance 5, Black Sleep | Cast 1,000 times | Fails about 50%; Charmed hero never fails |
| AT-CMB-13 | CMB-12 | Defender behind City Walls | Read defence; Wall Crusher attacks adjacent wall | +3 defence on a wall cell, plus the 1.31 city-battle +3 (CMB-12); breach about 50% |
| AT-CMB-14 | CMB-13 | Battle on a Chaos node's own square, Life spell 50 | Cast 1,000 times | About 50% fizzle; none with Node Mastery |
| AT-CMB-15 | CMB-15 | Wizard and caster hero in battle | Cast twice with wizard in one turn | Second wizard cast refused; hero may cast once |
| AT-CMB-16 | CMB-16 | Spells of each combat type known | Cast each | Effects applied as in the Spell reference tab |
| AT-CMB-17 | CMB-18 | Zombie Mastery active, battle won | End battle | Dead enemy normal units return as Zombies |
| AT-CMB-18 | CMB-19, CMB-26 | Win a battle killing 3 units | Read XP | Each surviving normal unit and hero +6 XP; summons +0 |
| AT-CMB-19 | CMB-21 | 6 bowmen and 1 swordsman attack | Start battle | 3 units in front (swordsman + 2 bowmen with the best melee), 4 bowmen behind |
| AT-CMB-20 | CMB-27 | Kill 4 enemies including a Great Drake; lose a level 3 hero | End battle | Fame +1 +1 − 2 |

## Diplomacy, AI, events and victory

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-DIP-01 | DIP-01 | Two wizards never seen | Try to open diplomacy; then let units meet | Not available; available after contact |
| AT-DIP-02 | DIP-02, DIP-13 | AI DP 30, base 10, no events | End 5 turns | DP 25 (drifts 1 per turn) |
| AT-DIP-03 | DIP-03 | Treaty states vary | Open Magic screen | Gems show none, pact, alliance, war; current spell with Detect Magic |
| AT-DIP-04 | DIP-04, DIP-14 | AI DP 10, then 11 | Propose Wizard Pact | Refused at 10; accepted at 11 (+20 DP) |
| AT-DIP-05 | DIP-14 | At war, AI losing; then AI winning | Propose peace | Accepted only while losing; lasts 8–13 turns |
| AT-DIP-06 | DIP-05, DIP-15 | Pact with AI | Attack its unit | Pact breaks; DP −40; other AIs' relations fall |
| AT-DIP-07 | DIP-15 | Pact; own unit ends turn 1 square from AI city | End 3 turns | DP loss on turn 1; pact broken after turn 3 |
| AT-DIP-08 | DIP-16 | AI on turn 99, DP −100 | End turn; then turn 100 | No AI-initiated war on the human before 100; war possible from 100 |
| AT-DIP-09 | DIP-16 | Threaten an AI | Read modifiers | Temporary modifiers −50, core reaction −30 |
| AT-DIP-10 | DIP-07, DIP-08, DIP-09 | Rival with 2 cities; take its fortress city | End turn | Rival banished, casts Spell of Return; when its last city falls it is eliminated and its summons vanish |
| AT-DIP-11 | DIP-10 | Rival with 400 mana, 300 gold | Capture its fortress | +200 mana, +150 gold, ≤ 2 spells, +5 fame |
| AT-AI-01 | AI-01, AI-05 | 4 AIs | Open Mirror for each | Each shows one of 6 personalities and an objective |
| AT-AI-02 | AI-02 | AI-only game (observer) | Run 100 turns | AIs found cities, research, hire heroes, clear lairs, attack |
| AT-AI-03 | AI-03, AI-09 | Impossible, AI city with 10 production | Read AI production | 40 (400%); unit gold upkeep halved |
| AT-AI-04 | AI-06 | 100 seeded games, Expansionist vs Perfectionist AIs | Count Settlers built by turn 50 | Expansionists build about twice as many |
| AT-AI-05 | AI-07, AI-08 | AI DP −60, Maniacal, at peace | Force re-evaluation 1,000 times | Climb chance per step = 60 / 2 + 25 = 55, adjusted by PM (−50); Peaceful AI at the same DP climbs less often; at war a 40% Jihad chance |
| AT-AI-06 | AI-10 | Hard and Impossible games | Read AI picks | 13 and 15 |
| AT-EVT-01 | EVT-01, EVT-03 | Normal, 20 turns since last event | Run 10,000 checks | Fire rate about 15 / 512 per turn |
| AT-EVT-02 | EVT-03 | Load a game | End 5 turns | No event fires |
| AT-EVT-03 | EVT-04 | One wizard far ahead | Force 1,000 bad events | That wizard is the most frequent victim |
| AT-EVT-04 | EVT-05 | Turn 149, Meteor forced | Fire | Rejected; allowed on turn 150 |
| AT-EVT-05 | EVT-05 | Gold 1,000 | Force Piracy | Loses 300–500, a multiple of 10 |
| AT-EVT-06 | EVT-06 | Plague in a pop-10 city | End 20 turns | Population loss chance 90% at 10, never below 2; ends only after turn 4 |
| AT-EVT-07 | EVT-07 | No overland enchantments | Force Disjunction | Rejected |
| AT-WIN-01 | WIN-01 | One rival left with one city | Capture it | Victory sequence and score screen |
| AT-WIN-02 | WIN-03 | Player's last city lost | End turn | Defeat sequence |
| AT-WIN-03 | WIN-04 | Win and lose games | Finish each | Win and lose animations play |
| AT-WIN-04 | WIN-05 | Normal, turn 300, fame 20, 60 spells, pop total 40, 2 wizards defeated, fortress kept | Win by conquest | Score 40 + 60 + 20 + 100 + 1,400 = 1,620 (20%) |
| AT-WIN-05 | WIN-06 | 11 finished games | Open Hall of Fame | 10 best listed with name, race, score % |

## UI, system and non-functional

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-UI-01 | UI-01 | Game started | Inspect main screen | Map, minimap, unit panel, gold/mana totals and per-turn change, Next Turn |
| AT-UI-02 | UI-02 | Main screen | Click each top-bar button | Game, Spells, Armies, Cities, Magic, Info, Plane open their screens |
| AT-UI-03 | UI-03 | Any screen | Right-click a unit, city, square, button and spell | Help window for each |
| AT-UI-04 | UI-05 | Open a city | Inspect | Cityscape, garrison of up to 9, upkeep summary |
| AT-UI-05 | UI-06 | UI inventory tab | Walk every row | Every screen, control, dialog and hotkey exists |
| AT-UI-06 | UI-07 | Settlers selected; then a spirit on a cleared node | Inspect unit panel | Build \[B\] shown; then Meld |
| AT-UI-07 | UI-08 | Main screen | Press F1–F9 | Surveyor, Cartographer, Apprentice, Historian, Astrologer, Chancellor, Tax Collector, Grand Vizier, Mirror |
| AT-UI-08 | UI-09 | Rival casts a global | End turn | Full-screen announcement with caster portrait |
| AT-UI-09 | UI-10 | Defeat a rival's fortress; win; lose; start program | Watch | Conquest zap, win, lose and intro cinematics play and can be skipped |
| AT-SYS-01 | SYS-01, SYS-04 | Game in progress | Save to slot 3, quit, load slot 3 | State identical; Continue loads the last autosave |
| AT-SYS-02 | SYS-04 | Turn 3 | End 1 turn, then 4 | Continue save written on turn 4 and 8 |
| AT-SYS-03 | SYS-05 | Delete settings file | Start game | 19 toggles on except Strategic Combat Only; new-game defaults Intro, 4, Normal, Medium |
| AT-SYS-04 | SYS-06 | Gold 29,990, income 50 | End turn | Gold 30,000 |
| AT-SYS-05 | SYS-07 | Time Stop active, mana 500 | End 3 turns | Mana 300, 100, then Time Stop ends; rivals do not act meanwhile |
| AT-NFR-01 | NFR-01 | Install | Open New Game | Single-player, Hotseat and Online offered; 2–14 wizards; map size selectable up to 240 × 160, default 60 × 40 |
| AT-NFR-02 | NFR-02 | Data files | Change Spearmen melee to 2 in data | Game uses 2 with no code change |
| AT-NFR-03 | NFR-03 | Same seed and save | Play the same 20 inputs twice | Identical results |

## Multiplayer and game size

Added 2026-12-02 for the version 1 scope in NFR-01. Online tests run two or more clients against one server build.

| Test | Requirements | Preconditions | Steps | Expected |
| --- | --- | --- | --- | --- |
| AT-MP-01 | NFR-01, LP-09 | Hotseat: 2 humans + 1 AI | Human 1 ends turn | Handover screen hides the map; human 2 then sees only their own fog of war |
| AT-MP-02 | NFR-01, LP-09 | Online sequential, 2 humans | Human 2 issues a move during human 1's turn | Command rejected; human 1's moves appear for human 2 only inside human 2's vision |
| AT-MP-03 | LP-09, NFR-03 | Online game, 2 humans | Inspect all messages sent to human 2 for 5 turns | No data about human 1's units or cities outside human 2's vision |
| AT-MP-04 | LP-10 | Online simultaneous, turn timer 60 s | Both press Ready; next turn, only one presses Ready | First turn ends at once; second ends when the timer runs out |
| AT-MP-05 | LP-10 | Simultaneous; two stacks plan paths to the same empty tile | Both move in the same turn | First arrival occupies the tile; the other path stops before it; no battle without an attack command |
| AT-MP-06 | LP-11 | Simultaneous, rule "pause only the two involved"; 3 humans | Human 1 attacks human 2 | Humans 1 and 2 are in battle; human 3 keeps moving; commands touching the engaged stacks are rejected |
| AT-MP-07 | LP-12 | Online, 2 humans | Disconnect human 2 for 90 s, then reconnect | AI takes the seat after the 60 s grace period; human 2 gets the seat back at the next command boundary with the current state |
| AT-MP-08 | LP-15, LP-21, NFR-04 | New game, 14 wizards, 2 × 240 × 160 | Play 10 turns on reference hardware | Distinct banner colours and starting positions; every AI turn under 5 s |
| AT-MP-09 | LP-21 | New game, map 120 × 80 | Generate and inspect | Both planes are 120 × 80, wrap east–west, and contain towers, nodes, lairs and neutral cities |
| AT-MP-10 | NFR-03 | Command log of a finished online game | Replay it on a native build and in the browser | Same state hash after every command |
