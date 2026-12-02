# Units & races

Reference data for the 14 races, city-built units, summoned creatures, experience and unit abilities, as in v1.31. Stats come from the [1994 manual](https://magmap.sourceforge.net/data/mommanual.pdf) appendix tables A, I, J, H and K, with the 1.31 corrections from [MOMFAQ v2.3](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT) applied; building bans come from [StrategyWiki: Buildings](https://strategywiki.org/wiki/Master_of_Magic/Buildings).

## Races

| Race | Plane | Growth (pop / turn) | Economy | Unit traits | Race-only units | Cannot build |
| --- | --- | --- | --- | --- | --- | --- |
| [Barbarians](https://masterofmagic.fandom.com/wiki/Barbarian) | Arcanus | +20 | — | +1 resistance; most units have Thrown | Berserkers | Animists', Bank, Cathedral, Fantastic Stable, Mechanicians', Merchants', Oracle, University, War College, Wizards' Guild |
| Beastmen | Myrror | 0 | 0.5 power per citizen | +1 melee, +1 resistance, +1 hit | Centaurs, Manticores, Minotaurs | Fantastic Stable, Maritime Guild, Merchants' Guild, Shipyard |
| Dark Elves | Myrror | −20 | 1 power per citizen | +3 resistance; most units have a magic ranged attack; high unit cost | Nightblades, Nightmares, Warlocks | Cathedral, Maritime Guild |
| Draconians | Myrror | −10 | 0.5 power per citizen | +2 resistance, +1 defence; all units fly | Doom Drakes, Air Ship | Fantastic Stable, Maritime Guild, Mechanicians' Guild |
| Dwarves | Myrror | −20 | 3 production per worker; double tax gold and double mineral gold, power and unit-cost cuts (ReMoM City\_Gold\_Production, Terrain.c) | +4 resistance, extra hits; Mountaineer | Hammerhands, Golem, Steam Cannon | Animists', Bank, Cathedral, Fantastic Stable, Maritime, Mechanicians', Merchants', Oracle, Parthenon, Shipyard, Stables, University, War College, Wizards' Guild |
| Gnolls | Arcanus | −10 | — | +2 melee | Wolf Riders | Alchemists', Animists', Armorers', Bank, Cathedral, Fantastic Stable, Maritime, Mechanicians', Merchants', Oracle, Parthenon, Sages', University, War College, Wizards' Guild (StrategyWiki also lists Library) |
| Halflings | Arcanus | 0 | 3 food per farmer | +2 resistance, +1 defence, Lucky | Slingers | Animists', Armorers', Bank, Fantastic Stable, Maritime, Mechanicians', Merchants', Oracle, Shipyard, Stables, University, War College, Wizards' Guild |
| High Elves | Arcanus | −20 | 0.5 power per citizen | +1 to-hit, +2 resistance, Forester | Longbowmen, Elven Lords, Pegasai | Cathedral, Maritime, Oracle, Parthenon |
| High Men | Arcanus | 0 | — | none | Pikemen, Paladins | Fantastic Stable |
| [Klackons](https://strategywiki.org/wiki/Master_of_Magic/Klackon) | Arcanus | −10 | 3 production per worker | +1 resistance; Spearmen, Swordsmen, Halberdiers +2 defence; no ranged units | Stag Beetle | Animists', Cathedral, Fantastic Stable, Maritime, Merchants', Oracle, Parthenon, Shipyard, Temple |
| Lizardmen | Arcanus | +10 | — | 2 hits, +1 defence, Swimming | Javelineers, Dragon Turtle | Alchemists', Animists', Bank, Fantastic Stable, Forester's, Maritime, Mechanicians', Merchants', Miners', Oracle, Sages', Sawmill, Shipwrights', Shipyard, University, War College, Wizards' Guild |
| Nomads | Arcanus | −10 | +50% trade gold | none | Pikemen, Horsebowmen, Rangers, Griffins | Maritime Guild, Wizards' Guild |
| Orcs | Arcanus | 0 | — | none | Wyvern Riders | none |
| [Trolls](https://masterofmagic.fandom.com/wiki/Trolls) | Myrror | −20 | — | +2 melee, 4 hits, +3 resistance, Regeneration; 4 figures | War Trolls, War Mammoths | Alchemists', Bank, Fantastic Stable, Maritime, Mechanicians', Merchants', Miners', Oracle, Sages', Shipyard, University, War College, Wizards' Guild |

Growth figures are the manual's ranking (fastest, fast, slow, slowest) mapped to the Fandom race pages' +20 / +10 / −10 / −20. Myrran races need the Myrran retort to start with. Growth and outpost-growth modifiers and the Cannot build lists were checked against the 1.31 race table (ReMoM \_race\_type\_table: direct bans) plus the building prerequisites (2 Dec 2026); StrategyWiki's lists differed for Beastmen, Dark Elves, Draconians, Gnolls, Halflings, High Elves, Klackons and Lizardmen. Unrest between races: Buildings & formulas tab.

## City-built units

Generic units exist for most races, with the race traits above added and the cost scaled by race (e.g. Barbarian Spearmen 15, Troll Spearmen 30; Halfling standard units 150%). Ranged shows strength, type and ammo. Gold upkeep is production cost / 50, rounded up (manual), except that every race's Spearmen and Dwarven Swordsmen cost no gold (ReMoM Patch\_Units\_Upkeep\_And\_Sound), plus 1 food.

| Unit | Race | Cost | Figures | Melee | Ranged | Def | Res | Hits | Moves | Abilities |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spearmen | Generic | 10 | 8 | 1 | — | 2 | 4 | 1 | 1 | — |
| Swordsmen | Generic | 20 | 6 | 3 | — | 2 | 4 | 1 | 1 | Large Shield |
| Bowmen | Generic | 30 | 6 | 1 | 1 missile (8) | 1 | 4 | 1 | 1 | — |
| Halberdiers | Generic | 40 | 6 | 4 | — | 3 | 4 | 1 | 1 | Negate First Strike |
| Cavalry | Generic | 40 | 4 | 4 | — | 2 | 4 | 3 | 2 | First Strike |
| Shamans | Generic | 50 | 4 | 2 | 2 magic (4) | 3 | 6 | 1 | 1 | Healer, Purify |
| Priests | Generic | 100 | 4 | 3 | 4 magic (4) | 4 | 7 | 1 | 1 | Healer, Purify, casts Healing once per battle |
| Magicians | Generic | 120 | 4 | 1 | 5 magic (4) | 3 | 8 | 1 | 1 | Missile Immunity, casts Fireball once per battle |
| Engineers | Generic | 40 | 6 | 1 | — | 1 | 4 | 1 | 1 | Construction (roads), Wall Crusher |
| Settlers | Generic | 60 | 1 | — | — | 1 | 4 | 10 | 1 | Create Outpost |
| Catapult | Generic | 100 | 1 | — | 10 boulder | 2 | 4 | 10 | 1 | Wall Crusher, Long Range |
| Trireme | Generic | 60 | 1 | 4 | — | 4 | 4 | 10 | 2 | Sailing, carries 2 |
| Galley | Generic | 100 | 1 | 6 | 2 missile (8) | 4 | 6 | 20 | 3 | Sailing, carries 5 |
| Warship | High Men, Barbarians, others with Maritime Guild | 160 | 1 | 8 | 10 boulder | 5 | 7 | 30 | 4 | Sailing, carries 3, Long Range |
| Berserkers | Barbarians | 120 | 6 | 7 | 3 thrown | 3 | 7 | 3 | 1 | Thrown |
| Centaurs | Beastmen | 100 | 4 | 3 | 2 missile (6) | 3 | 5 | 3 | 2 | — |
| Manticores | Beastmen | 160 | 2 | 5 | — | 3 | 6 | 7 | 2 | Flying, Poison 6 |
| Minotaurs | Beastmen | 200 | 2 | 12 | — | 4 | 7 | 12 | 1 | +2 to-hit, Large Shield |
| Nightblades | Dark Elves | 120 | 6 | 4 | — | 3 | 7 | 1 | 1 | Invisibility, Poison 1 |
| Nightmares | Dark Elves | 160 | 2 | 8 | 5 magic (4) | 4 | 8 | 10 | 3 | Flying |
| Warlocks | Dark Elves | 240 | 4 | 1 | 7 magic (4) | 4 | 9 | 1 | 1 | Missile Immunity, casts Doom Bolt once per battle |
| Doom Drakes | Draconians | 160 | 2 | 8 | 6 fire breath | 3 | 9 | 10 | 3 | Flying |
| Air Ship | Draconians | 200 | 1 | 5 | 8 boulder (10) | 5 | 8 | 20 | 4 | Flying, transport (manual 2; MOMFAQ 0) |
| Hammerhands | Dwarves | 160 | 6 | 8 | — | 4 | 9 | 4 | 1 | Mountaineer |
| Golem | Dwarves | 200 | 1 | 12 | — | 8 | 15 | 20 | 1 | Death and Poison Immunity |
| Steam Cannon | Dwarves | 180 | 1 | — | 12 boulder (10) | 2 | 9 | 12 | 1 | Mountaineer |
| Wolf Riders | Gnolls | 100 | 4 | 7 | — | 3 | 4 | 5 | 3 | — |
| Slingers | Halflings | 100 | 8 | 1 | 2 missile (6) | 2 | 8 | 1 | 1 | Lucky |
| Longbowmen | High Elves | 80 | 6 | 1 | 3 missile (8) | 2 | 6 | 1 | 1 | +1 to-hit, Forester, Long Range |
| Elven Lords | High Elves | 160 | 4 | 5 | — | 4 | 9 | 3 | 2 | Armour Piercing, First Strike, +2 to-hit, Forester |
| Pegasai | High Elves | 160 | 2 | 5 | 3 missile (8) | 4 | 8 | 5 | 3 | Flying, +1 to-hit, Forester |
| Pikemen | High Men, Nomads | 80 | 8 | 5 | — | 3 | 5 | 1 | 1 | Armour Piercing, Negate First Strike |
| Paladins | High Men | 200 | 4 | 6 | — | 5 | 8 | 4 | 2 | Armour Piercing, First Strike, Magic Immunity, Holy Bonus 1 |
| Stag Beetle | Klackons | 160 | 1 | 15 | 5 fire breath | 7 | 6 | 20 | 2 | — |
| Javelineers | Lizardmen | 120 | 6 | 4 | 3 thrown/missile (6) | 4 | 5 | 2 | 2 | Swimming |
| Dragon Turtle | Lizardmen | 100 (manual 120) | 1 | 10 | 5 fire breath | 8 | 8 | 15 | 2 | Swimming |
| Horsebowmen | Nomads | 60 | 4 | 4 | 2 missile (8) | 2 | 4 | 3 | 2 | — |
| Rangers | Nomads | 120 | 4 | 4 | 3 missile (8) | 4 | 6 | 2 | 2 | Pathfinding, Scouting 2 |
| Griffins | Nomads | 200 | 2 | 9 | — | 5 | 7 | 10 | 2 | Flying, Armour Piercing, First Strike |
| Wyvern Riders | Orcs | 200 | 2 | 5 | — | 5 | 7 | 10 | 3 | Flying, Poison 6 |
| War Trolls | Trolls | 160 | 4 | 8 | — | 4 | 8 | 5 | 2 | Regeneration |
| War Mammoths | Trolls | 240 | 2 | 10 | — | 6 | 9 | 12 | 2 | First Strike, Wall Crusher |

The manual's own Table I has known errors (Berserkers, Galley, Trireme, Hammerhands, Magicians, Nightmares, Warlocks, Wolf Riders); the rows above use MOMFAQ's 1.31 corrections. Race variants of the generic units (about 86 buildable unit types in all, per [Wikipedia](https://en.wikipedia.org/wiki/Master_of_Magic)) should be generated from this table plus race traits and then checked against in-game unit screens.

## Summoned creatures

Upkeep is mana per turn (— = combat-only summon, gone after battle). Defence values marked \* use MOMFAQ's 1.31 corrections to the manual.

| Creature | Realm | Figures | Melee | Ranged | Def | Res | Hits | Moves | Upkeep | Abilities |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Guardian Spirit | Life | 1 | 10 | — | 4 | 10 | 10 | 1 | 1 | Meld with node, Resistance to All +1 |
| Unicorns | Life | 4 | 5 | — | 3 | 7 | 6 | 2 | 5 | Teleporting, +1 to-hit, Poison Immunity, Resistance to All +2 |
| Angel | Life | 1 | 13 | — | 7\* | 8 | 15 | 3 | 15 | Flying, Dispel Evil, Holy Bonus 1, Illusion Immunity, +2 to-hit |
| Arch Angel | Life | 1 | 15 | — | 10\* | 12 | 18 | 4 | 20 | Flying, Holy Bonus 2, casts 40 points of Life spells per battle, Illusion Immunity, +3 to-hit |
| Skeletons | Death | 6 | 3 | — | 4 | 5 | 1 | 1 | — (spellbook) | Missile Immunity, Undead |
| Ghouls | Death | 4 | 4 | — | 3 | 6 | 3 | 1 | 1 | Poison 1, Create Undead |
| Night Stalker | Death | 1 | 7 | — | 3 | 8 | 10 | 2 | 1 | Death Gaze (−2), Invisibility |
| Werewolves | Death (Lycanthropy) | 6 | 5 | — | 1 | 6 | 5 | 2 | 5 | Weapon Immunity |
| Shadow Demons | Death | 4 | 5 | 4 magic | 4 | 8 | 5 | 1 | 7 | Flying, Non-corporeal, Plane Shift, Regeneration |
| Wraiths | Death | 4 | 7 | — | 6\* | 8 | 8 | 2 | 5 | Flying, Life Steal (−3), Non-corporeal, Weapon Immunity |
| Death Knights | Death | 4 | 9\* | — | 8\* | 9 | 8 | 3 | 8 | Armour Piercing, First Strike, +2 to-hit, Life Steal (−4) |
| Demon Lord | Death | 1 | 20 | 10 magic | 10\* | 12 | 20 | 2 | 15 | Flying, Life Steal (−5), Cause Fear, summons 3 Demons per battle |
| Demon | Death (via Demon Lord) | 1 | 14 | — | 5 | 7 | 12 | 2 | — | Flying |
| Zombies | Death (Zombie Mastery) | 6 | 3 | — | 2 | 3 | 3 | 1 | — | Undead |
| Hell Hounds | Chaos | 4 | 3 | 3 fire breath | 2 | 6 | 4 | 2 | 1 | — |
| Fire Elemental | Chaos | 1 | 12 | — | 4 | 6 | 10 | 1 | — | Poison and Stoning Immunity |
| Fire Giant | Chaos | 1 | 10 | 10 boulder | 5 | 7 | 15 | 2 | 3 | Fire Immunity, Mountaineer, Wall Crusher |
| Gargoyles | Chaos | 4 | 4 | — | 8 | 7 | 4 | 2 | 5 | Flying, Poison and Stoning Immunity |
| Doom Bat | Chaos | 1 | 10 | — | 5 | 7 | 20 | 4 | 8 | Flying, Fire Immunity, Immolation |
| Chimeras | Chaos | 4 | 7 | 4 fire breath | 5\* | 8 | 8 | 2 | 10 | Flying |
| Chaos Spawn | Chaos | 1 | 1 | — | 6\* | 10 | 15 | 1 | 12 | Flying, Death Gaze (−4), Doom Gaze 4, Stoning Gaze (−4), Poison 4 |
| Efreet | Chaos | 1 | 9 | 9 magic | 7\* | 10 | 12 | 3 | 15 | Flying, Fire Immunity, +2 to-hit, casts 20 points of Chaos spells per battle |
| Hydra | Chaos | 9 heads | 6 | 5 fire breath | 4 | 11 | 10 | 1 | 14 | Regeneration; each head is a figure |
| Great Drake | Chaos | 1 | 30\* | 30 fire breath\* | 10\* | 12 | 30 | 2 | 30 | Flying |
| War Bears | Nature | 2 | 7 | — | 3 | 6 | 8 | 2 | 2 | — |
| Sprites | Nature | 4 | 2 | 3 magic | 2 | 8 | 1 | 2 | 3 | Flying, Forester |
| Giant Spiders | Nature | 2 | 4 | — | 3 | 7 | 10 | 2 | 4 | Web, Poison 4 |
| Cockatrices | Nature | 4 | 4 | — | 3 | 7 | 3 | 2 | 8 | Flying, Stoning Touch (−3) |
| Basilisk | Nature | 1 | 15 | — | 4 | 7 | 30 | 2 | 7 | Stoning Gaze (−1) |
| Earth Elemental | Nature | 1 | 25 | — | 4 | 8 | 30 | 1 | — | Poison and Stoning Immunity, Wall Crusher |
| Stone Giant | Nature | 1 | 15 | 15 boulder | 8\* | 9 | 20 | 2 | 9 | Mountaineer, Poison and Stoning Immunity, Wall Crusher |
| Gorgons | Nature | 4 | 8 | — | 6 | 9 | 9 | 2 | 15 | Flying, Stoning Gaze (−2) |
| Behemoth | Nature | 1 | 25 | — | 9\* | 10 | 45 | 2 | 15 | — |
| Colossus | Nature | 1 | 20 | 20 boulder | 10\* | 15 | 30 | 2 | 17 | First Strike, Poison and Stoning Immunity, Wall Crusher |
| Great Wyrm | Nature | 1 | 25 | — | 12\* | 12 | 45 | 3 | 20 | Poison 15, Teleporting |
| Nagas | Sorcery | 2 | 4 | — | 3 | 7 | 6 | 1 | 2 | Swimming, Poison 4, First Strike, +1 to-hit |
| Floating Island | Sorcery | 1 | — | — | 0 | 10 | 45 | 2 | 5 | Sailing, carries 8 |
| Phantom Warriors | Sorcery | 6 | 3 | — | 0 | 6 | 1 | 1 | — | Illusion, Non-corporeal, Death Immunity |
| Phantom Beast | Sorcery | 1 | 18 | — | 0 | 8 | 20 | 2 | — | Illusion, Non-corporeal, Death Immunity |
| Air Elemental | Sorcery | 1 | 15 | — | 6 | 9 | 10 | 5 | — | Flying, Invisibility, Death, Poison, Stoning and Weapon Immunity |
| Storm Giant | Sorcery | 1 | 12 | 10 magic | 7\* | 9 | 20 | 2 | 10 | Lightning (Armour Piercing) on ranged and melee, Wall Crusher |
| Djinn | Sorcery | 1 | 15 | 8 magic | 8\* | 10 | 20 | 3 | 17 | Flying, Teleporting, Wind Walking, Weapon Immunity, casts 20 points of Sorcery spells per battle |
| Sky Drake | Sorcery | 1 | 20 | 20 lightning breath | 10\* | 14 | 25 | 4 | 25 | Flying, Illusion and Magic Immunity |
| Magic Spirit | Arcane | 1 | 5 | — | 4 | 8 | 10 | 1 | 1 | Meld with node, Non-corporeal |

Summoned creatures have no experience levels. Hydra, Werewolves, Demons and Zombies appear through other spells. Source: manual Table J; Magic Spirit moves 2 per turn per MOMFAQ.

## Experience levels

Normal units gain 1 XP per turn plus battle experience; Fighters' Guild starts new units at Regular and War College at Veteran; undead and summoned creatures gain none.

| Normal unit level | XP | Melee | To-hit | Def | Res | Hits |
| --- | --- | --- | --- | --- | --- | --- |
| Recruit | 0 | — | — | — | — | — |
| Regular | 20 | +1 | — | — | +1 | — |
| Veteran | 60 | +1 | — | +1 | +2 | — |
| Elite | 120 | +2 | +1 | +1 | +3 | +1 |
| Ultra-Elite (Warlord or Crusade) | not given in manual | +2 | +2 | +2 | +4 | +1 |
| Champion (Warlord and Crusade) | not given in manual | +3 | +3 | +2 | +5 | +2 |

| Hero level | XP | Melee | To-hit | Def | Res | Hits |
| --- | --- | --- | --- | --- | --- | --- |
| Hero | 0 | — | — | — | — | — |
| Myrmidon | 20 | +1 | — | +1 | +1 | +1 |
| Captain | 60 | +2 | — | +1 | +2 | +2 |
| Commander | 120 | +3 | +1 | +2 | +3 | +3 |
| Champion | 200 | +4 | +1 | +2 | +4 | +4 |
| Lord | 300 | +5 | +2 | +3 | +5 | +5 |
| Grand Lord | 450 | +6 | +2 | +3 | +6 | +6 |
| Super Hero | 600 | +7 | +3 | +4 | +7 | +7 |
| Demi-God | 1,000 | +8 | +3 | +4 | +8 | +8 |

Source: manual Tables H and K. Warlord adds one level to every unit; Crusade adds one level to normal units.

## Unit abilities glossary

Hero-only abilities are marked (H); each has a Super form worth 50% more. Effects paraphrase the manual's list of special unit abilities.

| Ability | Effect |
| --- | --- |
| Agility (H) | +1 defence per hero level |
| Arcane Power (H) | +1 magic ranged strength per hero level |
| Armour Piercing | Defender uses half its shields, rounded down |
| Armsmaster (H) | Normal units in the stack gain 2 XP per hero level each turn |
| Blademaster (H) | +10% to-hit per 2 hero levels |
| Bonus to Hit (+n) | +10% to-hit per point |
| Caster / Spell Caster (H) | Own mana pool of 2.5 × (casting skill + 1) per level, each Caster pick adding 1 skill (ReMoM COMBINIT.c), for combat spells; half adds to the wizard's skill in the fortress city |
| Cause Fear | Enemies that fail resistance may not attack in melee |
| Charmed (H) | Always passes resistance rolls |
| Constitution (H) | +1 hit per hero level |
| Construction | Builds roads (2–8 turns per tile by terrain, faster with more engineers) |
| Create Outpost | Founds a city |
| Create Undead | Units it kills that lost over half their hits rise as undead for its owner |
| Creature Summoning | Summons a creature in battle instead of attacking |
| Death Gaze (−n) | Before melee, adjacent enemies resist at −n or die |
| Death Touch | After melee, enemies resist or die |
| Doom Gaze (n) | Before melee, n damage that ignores defence |
| Fire Breath / Lightning Breath (n) | Before melee when attacking; no counter-attack; lightning is armour piercing |
| Fire / Cold / Poison / Stoning / Death / Illusion Immunity | Ignores that attack type; Illusion Immunity also sees invisible units |
| First Strike | Strikes before the defender when attacking |
| Forester | Stack moves through forest at 1 MP |
| Healer | Stack heals an extra 20% per turn |
| Holy Bonus (n) | Friendly units in battle get +n attack, defence and resistance (best only) |
| Illusion | Attack ignores the defender's shields |
| Immolation | Fire attack on each adjacent enemy during melee |
| Inherent Spell Knowledge (H) | Extra combat spells |
| Innate spell | Casts a named spell once per battle |
| Invisibility | Enemies −10% to-hit; ranged attacks only from adjacent tiles |
| Large Shield | +2 defence against ranged and breath attacks |
| Leadership (H) | +1 attack per 3 hero levels to normal units in the stack (best only) |
| Legendary (H) | +fame per hero level while serving and better mercenaries |
| Life Steal (−n) | Drains hits on a failed resistance roll and heals the attacker |
| Long Range | Missile penalty capped at −10% |
| Lucky | +10% to hit, block and resist |
| Magic Immunity | Unaffected by spells; ranged magic counts 50 shields |
| Meld with Node | Spirit claims a cleared node |
| Might (H) | +1 attack per hero level |
| Missile Immunity | Missile attacks count 50 shields |
| Mountaineer | Stack moves through hills and mountains at 1 MP |
| Negate First Strike | Cancels the attacker's First Strike |
| Noble (H) | No upkeep; +10 gold per turn |
| Non-corporeal | 1 MP per tile overland; passes walls |
| Pathfinding | Stack moves 1 MP per tile on any land |
| Plane Shift / Planar Travel | Moves between Arcanus and Myrror |
| Poison (n) | n poison damage, resisted per point |
| Prayermaster (H) | +resistance per hero level to friendly units (best only) |
| Purify | Removes corruption from a tile over 4 turns (10 unit-turns per manual) |
| Regeneration | Heals 1 hit per combat turn and fully after battle; revives after a won battle |
| Resistance to All (n) | Friendly units in battle +n resistance (best only) |
| Sage (H) | +3 research per hero level |
| Scouting (n) | Sees n tiles overland |
| Stoning Gaze / Touch (−n) | Resist at −n or be turned to stone |
| Swimming / Sailing / Flying | Movement types (flying 1 MP per tile; non-flyers can only reach flyers with ranged, breath, gaze or thrown attacks) |
| Teleporting | Moves to any free combat tile for 2 MP |
| Thrown (n) | Ranged-style attack before melee; no counter-attack |
| Undead | Cannot heal; immune to cold, poison and death; targeted by anti-undead spells |
| Wall Crusher | Breaches city walls (50% adjacent, 25% at range) |
| Weapon Immunity | Normal weapons face at least 10 shields; no effect on magical attacks |
| Web | Holds a target until it breaks free; webbed units cannot fly |
| Wind Walking | Whole stack flies overland |
