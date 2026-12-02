# Buildings & formulas

City buildings and the economic, magic and combat formulas of v1.31, for implementation and testing. Each table names its source; race bans are in the Units & races tab.

## Buildings

Cost is production; upkeep is gold per turn. Source: [StrategyWiki: Buildings](https://strategywiki.org/wiki/Master_of_Magic/Buildings), checked against manual Table G (Barracks 30/1, Granary 40/1, Library 60/1, Marketplace 100/1, Sawmill 100/2, Temple 200/2, Bank 250/3, Cathedral 800/4, Wizards' Guild 1,000/5 all match).

| Building | Cost | Upkeep | Requires | Effect |
| --- | --- | --- | --- | --- |
| Barracks | 30 | 1 | — | Units beyond Spearmen |
| Smithy | 40 | 1 | — | Swordsmen; leads to Armory, Marketplace, Sawmill, Stables |
| Builders' Hall | 60 | 1 | — | Engineers; leads to most civic buildings |
| Shipwrights' Guild | 100 | 1 | Water access | Triremes |
| Armory | 80 | 2 | Barracks, Smithy | Halberdiers and race elite units |
| Fighters' Guild | 200 | 3 | Armory | New units start Regular |
| Armorers' Guild | 350 | 4 | Fighters' Guild | Heavy units (e.g. Paladins) |
| War College | 500 | 5 | Armorers' Guild, University | New units start Veteran |
| Stables | 80 | 2 | Smithy; grassland in catchment | Cavalry |
| Animists' Guild | 300 | 5 | Stables, Temple | 3 food per farmer (not cumulative with Halflings), −1 unrest, 1/6 healing, Nightshade |
| Fantastic Stable | 600 | 6 | Animists', Armorers' Guild, Stables | Flying and fantastic mounts |
| Sawmill | 100 | 2 | Smithy; forest in catchment | +25% production |
| Forester's Guild | 200 | 2 | Sawmill | +2 food, +25% production |
| Shipyard | 200 | 2 | Sawmill, Shipwrights' Guild | Galleys |
| Maritime Guild | 400 | 4 | Armory, Shipyard | Warships |
| Miners' Guild | 300 | 3 | Builders' Hall; hills or mountains | +50% production, +50% mineral bonuses |
| Mechanicians' Guild | 600 | 5 | Miners' Guild, University | +50% production |
| Granary | 40 | 1 | Builders' Hall | +2 food, +20 growth |
| Farmers' Market | 100 | 2 | Granary, Marketplace | +3 food, +30 growth |
| Marketplace | 100 | 1 | Smithy | +50% gold |
| Bank | 250 | 3 | Marketplace, University | +50% gold |
| Merchants' Guild | 600 | 5 | Bank, Shipyard | +100% gold |
| Library | 60 | 1 | Builders' Hall | +2 research |
| Sages' Guild | 120 | 2 | Library | +3 research, Nightshade |
| University | 300 | 3 | Sages' Guild | +5 research |
| Alchemists' Guild | 250 | 3 | Sages' Guild | +3 power; magic (or mithril/adamantium) weapons |
| Wizards' Guild | 1,000 | 5 | Alchemists' Guild, University | +8 research, +3 power (ReMoM City\_Mana\_Production; no mana upkeep in code) |
| Shrine | 100 | 1 | Builders' Hall | +1 power, −1 unrest, Nightshade |
| Temple | 200 | 2 | Shrine | +2 power, −1 unrest, Nightshade |
| Parthenon | 400 | 3 | Temple | +3 power, −1 unrest |
| Cathedral | 800 | 4 | Parthenon | +4 power, −1 unrest |
| Oracle | 500 | 4 | Parthenon, University | −2 unrest, sight radius 4 |
| City Walls | 150 | 2 | Builders' Hall | Walls in city combat, sight radius 3 |

Non-buildable: Wizard's Fortress (power from spellbooks; cannot be sold) and Summoning Circle. Housing (faster growth) and Trade Goods (production to gold) are build options, not buildings. Selling returns one third of the cost (City Walls one sixth, minimum 1), one building per city per turn (ReMoM City\_Sell\_Building\_Value; the manual's "half" is wrong for 1.31).

## Taxes and unrest

Rebels = population × (tax unrest % + racial unrest %), then reduced by religious buildings (−1 each, ×1.5 with Divine or Infernal Power), Animists' Guild (−1), Oracle (−2), garrison (−1 per 2 normal units or heroes, only while other relief is below the rebel count), Just Cause (−1 in every city), Stream of Life and Gaia's Blessing; raised by Famine (+25% unrest), Pestilence (+2), Cursed Lands (+1), Dark Rituals (+1), Evil Presence (cancels religious relief unless the owner has Death books) and a rival's Armageddon (+2) or Great Wasting (+1), which also cancel all building relief (ReMoM City\_Rebel\_Count). Rebels produce nothing. A Klackon capital reduces unrest in Klackon cities by 2. Sources: [Apolyton thread on MoM unrest](https://apolyton.net/forum/other-games/other-games-aa/129756-mom-city-unrest), manual.

| Tax (gold per citizen) | 0 | 0.5 | 1 (default) | 1.5 | 2 | 2.5 | 3 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Unrest | 0% | 10% | 20% | 30% | 45% | 60% | 75% |

### Racial unrest

Row = race of the city, column = race of the capital; each point is +10% unrest. Same race = none; a Klackon city under a Klackon capital gets −2.

| City \\ Capital | Ba | Be | DE | Dr | Dw | Gn | Ha | HE | HM | Kl | Li | No | Or | Tr |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Barbarians | — | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 0 | 0 | 1 |
| Beastmen | 1 | — | 2 | 2 | 2 | 0 | 1 | 2 | 1 | 2 | 1 | 1 | 1 | 2 |
| Dark Elves | 1 | 2 | — | 2 | 3 | 2 | 2 | 4 | 2 | 2 | 2 | 2 | 2 | 3 |
| Draconians | 1 | 2 | 2 | — | 2 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 1 | 2 |
| Dwarves | 1 | 2 | 3 | 2 | — | 1 | 0 | 3 | 0 | 2 | 1 | 0 | 3 | 4 |
| Gnolls | 1 | 0 | 2 | 1 | 1 | — | 0 | 1 | 1 | 2 | 2 | 1 | 0 | 0 |
| Halflings | 1 | 1 | 2 | 1 | 0 | 0 | — | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| High Elves | 1 | 2 | 4 | 1 | 3 | 1 | 0 | — | 0 | 2 | 1 | 0 | 2 | 3 |
| High Men | 1 | 1 | 2 | 1 | 0 | 1 | 0 | 0 | — | 2 | 1 | 0 | 0 | 1 |
| Klackons | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | −2 | 2 | 2 | 2 | 2 |
| Lizardmen | 1 | 1 | 2 | 1 | 1 | 2 | 0 | 1 | 1 | 2 | — | 1 | 1 | 1 |
| Nomads | 0 | 1 | 2 | 1 | 0 | 1 | 0 | 0 | 0 | 2 | 1 | — | 0 | 1 |
| Orcs | 0 | 1 | 2 | 1 | 3 | 0 | 0 | 2 | 0 | 2 | 1 | 0 | — | 0 |
| Trolls | 1 | 2 | 3 | 2 | 4 | 0 | 0 | 3 | 1 | 2 | 1 | 1 | 0 | — |

The Fandom pages for [Barbarians](https://masterofmagic.fandom.com/wiki/Barbarian) and [Trolls](https://masterofmagic.fandom.com/wiki/Trolls) agree with these rows.

## Formulas and constants

| Area | Rule (v1.31) | Source |
| --- | --- | --- |
| Maximum population | Half the sum of catchment food (grassland 1.5; river, river mouth, Sorcery node 2; Nature node 2.5; forest, hills, shore 0.5; swamp and others 0; corrupted squares excluded; shared squares count in full), ×1.5 Gaia's Blessing before halving, ×0.5 Famine, then +2 Granary, +3 Farmers' Market, +2 per Wild Game (+1 if shared); fractions dropped; capped at 25 (ReMoM City\_Maximum\_Size). The Surveyor's estimate halves shared squares and counts Wild Game as only +0.5 (1.31 bug) | [Fandom: Maximum Population](https://masterofmagic.fandom.com/wiki/Maximum_Population) |
| City sizes | Hamlet 1–4, Village 5–8, Town 9–12, City 13–16, Capital 17–25 | Manual |
| Outposts | Start at 3 of 10 houses (ReMoM Create\_Outpost; LP 76; the manual implies 1); each turn a growth roll adds 1d3 and a 5% shrink roll removes 1d2 (details in World & encounters); at 10 a 1-pop city; the difficulty growth multiplier (100–400%) applies to every outpost, the human's too (1.31 bug) | Manual; MOMFAQ |
| Growth | Faster the larger the gap to maximum population; race modifier (−20 to +20), Granary +20, Farmers' Market +30, Housing, Population Boom ×2 | Manual; StrategyWiki |
| Food | Farmer 2 (Halfling or Animists' Guild 3, not cumulative); farmer food above half the catchment food counts half; Forester's Guild +2, Granary +2, Farmers' Market +3, Wild Game +2; citizen and normal unit eat 1; surplus sells 2:1 for gold (ReMoM City\_Food\_Production) | Manual |
| Production | Worker 2 (Dwarf, Klackon 3), farmer 0.5; Sawmill, Forester's +25%; Miners', Mechanicians' +50%; coal −10% and iron −5% unit cost | Manual; StrategyWiki |
| Gold | Tax × non-rebel citizens; +50% Marketplace, +50% Bank, +100% Merchants' Guild; road trade bonus 0.5% (same race) or 1% (other race) of base gold per citizen of the linked city, capped at 3% × population together with river +20%, shore +10% and Nomads +50%; Prosperity +100%; Dwarves double tax and mineral gold; Trade Goods add half the production; at most 255 gold per city (ReMoM City\_Gold\_Production) | Manual; MOMFAQ |
| Unit gold upkeep | production cost / 50, rounded up (every race's Spearmen and Dwarven Swordsmen 0; Noble heroes, Torin and undead normal units 0); −1 gold per fame point overall; AI wizards pay 75% on Hard and 50% on Impossible (ReMoM Patch\_Units\_Upkeep\_And\_Sound, Unit\_Gold\_Upkeep, Player\_Armies\_Gold\_Upkeep) | Manual; Fandom: Fame; MOMFAQ |
| Buy price | 4× remaining cost with nothing invested; 3× while invested production < half the remaining cost; 2× from there (i.e. from one third of the total) (ReMoM City\_Cost\_To\_Buy\_Product) | MOMFAQ |
| Alchemy | 2 gold ↔ 1 mana (1:1 with Alchemy) | Manual |
| Fortress power | 1 per spellbook (+5 when the fortress is on Myrror, which in practice means Myrran wizards; ReMoM CITYCALC.c. The 1.0 manual said doubled) | StrategyWiki |
| Casting skill | Start 2 per book (+10 Archmage); skill N is reached above N × (N − 1) points in total (ReMoM Player\_Base\_Casting\_Skill); Archmage ×1.5 points; Caster hero in fortress city adds half its mana pool to overland skill | [Fandom: Spell Casting Skill](https://masterofmagic.fandom.com/wiki/Spell_Casting_Skill) |
| Mana Focusing | Power→mana ×1.25 | [Fandom: Mana Focusing](https://masterofmagic.fandom.com/wiki/Mana_Focusing) |
| Research | Power share + buildings + Sage heroes (+3 per level); Sage Master +25%; Mastery +15% in realm; 8+ books −10% cost per book over 7 | Fandom; manual |
| Combat spell range | ×0.5 at fortress, ×1 at 1–5 tiles, ×1.5 at 6–10, ×2 at 11–15, ×2.5 at 16–20, ×3 at 21+ or other plane; Channeler max ×1 | [Fandom: Casting Cost](https://masterofmagic.fandom.com/wiki/Casting_Cost) |
| Dispel | Chance = D / (D + I × C); D = dispel mana (×2 Runemaster, ×3 for True spells), C = target cost, I = 1 (+1 Archmage, +1 realm Mastery) | [Fandom: Archmage](https://masterofmagic.fandom.com/wiki/Archmage), [Runemaster](https://masterofmagic.fandom.com/wiki/Runemaster) |
| Node fizzle | Only in a battle on the node square itself, an off-realm combat spell is dispelled as if by 50 mana (ReMoM CMBMAGIC.c; the rest of the aura gives realm creatures +2 melee, ranged, defence and resistance, ReMoM Battle\_Unit\_Special\_Stats): it fails with chance 50 / (cost + 50), e.g. Fire Bolt (5) 91%, Air Elemental (50) 50% | MOMFAQ |
| To-hit and block | 30% per attack or shield point; +10% per to-hit bonus; Lucky +10% | Manual |
| Resistance | Roll d10; resists if ≤ resistance − spell penalty (each point 10%) | Manual |
| Ranged distance | −10% per full 3 tiles: 30% at 0–2, 20% at 3–5, 10% at 6+ (1.31 code, as MOMFAQ; the manual's 3–4 / 5+ is wrong); Long Range max −10% | Manual |
| Immunities | Magic and Missile Immunity = 50 shields vs that attack; Weapon Immunity = at least 10 shields vs normal weapons; Invulnerability ignores the first 2 hits | MOMFAQ |
| Walls | +3 defence behind City Walls (+1 flyers, +1 once breached); Wall Crusher 50% adjacent / 25% ranged | Manual |
| Battle limits | 50 turns per side, then the attacker withdraws; 9 units per side; combat summons need < 9 units | Manual |
| Fleeing | Unit 50% lost; hero 25% (0% for the human on Intro, Easy); surviving attackers return to their starting square, defenders scatter to free adjacent squares or are lost (ReMoM Retreat\_From\_Combat) | Manual |
| Healing | 5% field, 10% city, 1/6 (about 17%) with Animists' Guild, +20% with a Healer; Death creatures and undead do not heal (ReMoM Heal\_All\_Units) | Manual |
| Fame gains | Town / city / capital-size conquest +1 / +2 / +3; kill 4+ units +1; kill a very rare creature +1; banish a wizard +5; Just Cause +10; Legendary +3 per hero level | Manual; [Fandom: Fame](https://masterofmagic.fandom.com/wiki/Fame) |
| Offer chances per turn | Hero 3% +1% per 25 fame, divided by ((heroes owned + 1) / 2 + 1) in integers, AI +10 points; no mercenaries before turn 30; mercenary 1% +1% per 20 fame; merchant 2% +1% per 25 fame (cap 10%); Famous doubles each | Fandom: Fame |
| Mercenary quality | Two d100 + fame rolls: ≤60 / 61–90 / 91+ give 1 / 2 / 3 units and 20 / 60 / 120 XP | Fandom: Fame |
| Fortress capture | Victor gains half the loser's mana and half its gold, up to 2 spells, +5 fame | [Fandom: Spell of Return](https://masterofmagic.fandom.com/wiki/Spell_of_Return) |
| Score | (2 × fame + spells known + own city population / 2 + 50 per wizard defeated + 250 for Spell of Mastery + 2,000 − 2 per turn if the player keeps a fortress and no rival won by Spell of Mastery (1.31 code; MOMFAQ says 200 per wizard)) × difficulty (0.5 / 0.75 / 1 / 2 / 3); shown as % of 8,000 | MOMFAQ §10.7 |
| Autosave and stacks | Continue save automatic; 9 units per stack and per city garrison; vault holds 4 items | Manual |

## Building availability by race

✓ = can build, — = cannot (direct race ban from the Units & races tab, or a banned prerequisite). Terrain needs (shore, forest, hills, grassland) still apply. StrategyWiki also bans the Library for Gnolls; the manual does not. Direct race bans checked against the 1.31 race table (ReMoM \_race\_type\_table, 2 Dec 2026); derived bans use the prerequisites above, which sit in the BUILDDAT data file.

| Building | Ba | Be | DE | Dr | Dw | Gn | Ha | HE | HM | Kl | Li | No | Or | Tr |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Barracks | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Smithy | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Builders' Hall | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Shipwrights' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| Armory | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Fighters' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Armorers' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| War College | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Stables | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Animists' Guild | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | — | — | ✓ | ✓ | ✓ |
| Fantastic Stable | — | — | ✓ | — | — | — | — | ✓ | — | — | — | ✓ | ✓ | — |
| Sawmill | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| Forester's Guild | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ |
| Shipyard | ✓ | — | ✓ | ✓ | — | ✓ | — | ✓ | ✓ | — | — | ✓ | ✓ | — |
| Maritime Guild | ✓ | — | — | — | — | — | — | — | ✓ | — | — | — | ✓ | — |
| Miners' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Mechanicians' Guild | — | ✓ | ✓ | — | — | — | — | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Granary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Farmers' Market | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Marketplace | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Bank | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Merchants' Guild | — | — | ✓ | ✓ | — | — | — | ✓ | ✓ | — | — | ✓ | ✓ | — |
| Library | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sages' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| University | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Alchemists' Guild | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — |
| Wizards' Guild | — | ✓ | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | — | — | ✓ | — |
| Shrine | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Temple | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| Parthenon | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| Cathedral | — | ✓ | — | ✓ | — | — | ✓ | — | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| Oracle | — | ✓ | ✓ | ✓ | — | — | — | — | ✓ | — | — | ✓ | ✓ | — |
| City Walls | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

## Formulas added from the 1.31 code

| Area | Rule (v1.31) | Source |
| --- | --- | --- |
| City growth per turn (× 10 people) | ((max size − population + 1) / 2 + race modifier) + 2 Granary + 3 Farmers' Market; × 2 Stream of Life; × 2 Population Boom; × (100 − 25 Dark Rituals + Housing bonus)%; 0 at max size or 25 | ReMoM City\_Growth\_Rate |
| Housing bonus | +50% at population 1, else +% of citizens who are workers; +10% Sawmill, +15% Builders' Hall | ReMoM City\_Growth\_Rate |
| Starvation | food below population: growth = (food − population) × 5; max size 0: city loses all population | ReMoM City\_Growth\_Rate |
| Neutral and AI growth | neutral × 1/2 and stops at 2 × (d + 1); AI × difficulty growth multiplier | ReMoM; AI & diplomacy tab |
| Unit cost in production | unit cost × (100 − mineral reductions)%: coal −10%, iron −5% per special in the catchment | ReMoM City\_Apply\_Production; manual |
| Casting cost | base × 5 for overland unit enchantments; × 1.5 for Life and Nature while any Evil Omens is active; − (10% per book over 7 + 15% realm Mastery + 25% Conjurer (summons) + 25% Runemaster (Arcane) + 50% Artificer (item spells)), uncapped; combat casting costs ignore Evil Omens (1.31 bug, CMBMAGIC.c) | ReMoM Casting\_Cost, Casting\_Cost\_Reduction |
| Item cost | base by type (sword, mace, axe, bow, shield, chain 100; staff, plate 300; wand 200; jewelry 50) + power costs (non-spell powers × 2 on jewelry) + spell charges at spell cost × charges × 20 | ReMoM ItemMake.c |
| Battle XP | 2 per enemy unit killed, to each surviving normal unit and hero of the winner | ReMoM End\_Of\_Combat |
| Experience caps | normal units stop at 120 XP (Elite); heroes at 1,000 (Demi-God); +1 level Warlord, +1 level Crusade (max level index 8) | ReMoM Calc\_Unit\_Level |
| Hero hiring fee | unit cost + level × cost / 4; Charismatic halves it | ReMoM HIRE.c |
| Mercenary price | cost × (3 + level) / 2 × count; Charismatic halves it | ReMoM Generate\_Mercenaries |
| Merchant price | item value × 3; Charismatic halves it | ReMoM Determine\_Offer |
| Random events | fire if 1d512 ≤ turns since last event × (50/67/75/80/100%); Piracy 30–50% of gold; Donation 105–600 gold | ReMoM EVENTS.c |
| Reserves | gold and mana capped at 30,000 | ReMoM Next\_Turn\_Calc |
| Time Stop | 200 mana per turn | ReMoM Next\_Turn\_Calc |
