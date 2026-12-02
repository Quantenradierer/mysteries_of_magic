# Heroes & items

The 35 heroes and the item-creation rules of v1.31. Hero stats are base (level 0) values from [MOMFAQ v2.3 §10.11](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT); item data from [Fandom: Crafting](https://masterofmagic.fandom.com/wiki/Crafting) and manual Tables L and M.

## Heroes

Upkeep is gold per turn (Torin: mana). Random picks = number of extra abilities rolled when the hero is generated. Caster n = combat mana per hero level (level + 1 multiplies it), 2.5 × (casting skill + 1) from the hero template; random picks and Caster values are checked against ReMoM \_hero\_premade\_table and COMBINIT.c (2 Dec 2026), the rest is MOMFAQ. Hiring fee = cost + level × cost / 4 (ReMoM Hire\_Hero\_Popup); unit costs sit in the UNITS data file.

| Hero | Title | Upkeep | Melee | Ranged | Def | Res | Hits | Fixed abilities | Random picks | Availability |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Brax | Dwarf | 2 | 5 | — | 4 | 10 | 10 | Constitution, Mountaineer | 0 | Hire or Summon Hero |
| Gunther | Barbarian | 2 | 5 | — | 3 | 6 | 10 | Might, Thrown 3 | 0 | Hire or Summon Hero |
| Zaldron | Sage | 2 | 1 | 6 magic | 4 | 6 | 5 | Sage, Caster 7.5 | 0 | Hire or Summon Hero |
| B'Shan | Dervish | 2 | 4 | 4 missile | 4 | 6 | 6 | Noble | 0 | Hire or Summon Hero |
| Rakir | Beastmaster | 2 | 5 | — | 4 | 6 | 7 | Caster 5, Scouting 3, Forester | 0 | Hire or Summon Hero |
| Valana | Bard | 2 | 4 | — | 5 | 6 | 6 | Caster 5, Leadership | 0 | Hire or Summon Hero |
| Bahgtru | Orc Warrior | 2 | 5 | — | 4 | 6 | 8 | Mountaineer, Thrown 3 | 1 | Hire or Summon Hero |
| Serena | Healer | 2 | 3 | 6 magic | 5 | 7 | 5 | Caster 7.5, Healer | 1 | Hire or Summon Hero |
| Shuri | Huntress | 2 | 5 | 4 missile | 3 | 6 | 7 | Blademaster, Pathfinding | 1 | Hire or Summon Hero |
| Theria | Thief | 2 | 5 | — | 6 | 6 | 7 | Agility, Charmed | 0 | Hire or Summon Hero |
| Greyfairer | Druid | 3 | 1 | 8 magic | 5 | 6 | 7 | Caster 7.5, Scouting 3, Purify | 0 | Hire or Summon Hero |
| Taki | War Monk | 3 | 6 | — | 5 | 6 | 6 | Agility | 1 | Hire or Summon Hero |
| Reywind | Warrior Mage | 3 | 4 | 4 magic | 5 | 6 | 7 | Caster 5 | 1 | Hire or Summon Hero |
| Malleus | Magician | 3 | 1 | 7 magic | 5 | 9 | 5 | Arcane Power, Caster 10, knows Flame Strike | 1 | Hire or Summon Hero |
| Tumu | Assassin | 3 | 3 | — | 5 | 6 | 6 | Blademaster, Poison 5 | 1 | Hire or Summon Hero |
| Jaer | Wind Mage | 4 | 1 | 6 magic | 5 | 6 | 7 | Caster 7.5, Wind Walking | 1 | Hire or Summon Hero |
| Marcus | Ranger | 4 | 6 | 5 missile | 5 | 6 | 8 | Scouting 2, Pathfinding, Might, Caster 5 | 0 | Hire or Summon Hero |
| Fang | Draconian | 4 | 7 | — | 5 | 6 | 8 | Flying 3, Fire Breath 5, Might | 2 | Hire or Summon Hero |
| Morgana | Witch | 4 | 1 | 8 magic | 5 | 6 | 5 | Charmed, Caster 10 | 2 | Hire or Summon Hero |
| Aureus | Golden One | 4 | 6 | 6 magic | 7 | 6 | 6 | — | 2 | Hire or Summon Hero |
| Shin Bo | Ninja | 6 | 6 | — | 5 | 6 | 7 | Invisibility, Blademaster | 2 | Hire or Summon Hero |
| Spyder | Rogue | 6 | 7 | — | 5 | 6 | 8 | Leadership, Legendary | 1 | Hire or Summon Hero |
| Shalla | Amazon | 6 | 7 | — | 4 | 6 | 8 | Charmed, Thrown 4, Might, Blademaster | 1 | Hire or Summon Hero |
| Yramrag | Warlock | 6 | 1 | 8 magic | 5 | 9 | 5 | Caster 10 | 1 | Hire or Summon Hero |
| Mystic X | Unknown | 6 | 5 | 5 magic | 4 | 9 | 8 | Caster 5 | 5 | Hire or Summon Hero |
| Aerie | Illusionist | 10 | 1 | 6 magic | 4 | 6 | 5 | Illusion, Caster 10 | 2 | Champion (Sorcery) |
| Deth Stryke | Swordsman | 10 | 5 | — | 4 | 6 | 10 | Armsmaster, Constitution, Might, Leadership, Legendary | 1 | Champion |
| Elana | Priestess | 10 | 2 | 7 magic | 5 | 6 | 5 | Healer, Purify, Caster 12.5, Prayermaster, Charmed, Noble, Arcane Power | 0 | Champion |
| Roland | Paladin | 10 | 9 | — | 5 | 6 | 8 | Magic Immunity, Armour Piercing, First Strike, Healer, Legendary, Prayermaster, Might | 1 | Champion (Life) |
| Mortu | Black Knight | 10 | 9 | — | 5 | 6 | 10 | Magic Immunity, Armour Piercing, First Strike, Might, Constitution, Blademaster | 1 | Champion |
| Alorra | Elven Archer | 10 | 5 | 8 missile | 6 | 6 | 6 | Forester, Armsmaster, Charmed, Blademaster, Caster 5 | 3 | Champion (Nature) |
| Sir Harold | Knight | 10 | 8 | — | 5 | 6 | 10 | Leadership, Legendary, Constitution, Noble | 1 | Champion |
| Ravashack | Necromancer | 10 | 1 | 8 magic | 5 | 6 | 5 | Arcane Power, Caster 12.5, Life Steal | 2 | Champion (Death) |
| Warrax | Chaos Warrior | 10 | 8 | 8 magic | 5 | 8 | 8 | Armour Piercing, Caster 10, Arcane Power, Prayermaster | 3 | Champion (Chaos) |
| Torin | The Chosen | 10 mana | 12 | — | 7 | 12 | 12 | Caster 15, Magic Immunity, Prayermaster, Might, Constitution, Leadership | 2 | Incarnation only |

Champions need 40+ fame to be offered and can be summoned with Summon Champion; those tied to a realm (in brackets) are offered only to wizards holding a book of that realm (MOMFAQ). Offered heroes reach at most Champion level (ReMoM Hire\_Hero\_Popup). Races are not stated in the sources checked (MOMFAQ guesses Brax Dwarf, Gunther Barbarian, Alorra High Elf, B'Shan Nomad; most others High Men).

## Item types and attribute limits

Item cost = base cost + cost of each power; jewelry doubles the cost of non-spell bonuses. At most 4 powers per item. Enchant Item allows only powers costing 200 or less; Create Artifact has no limit. Artificer −50% and Runemaster −25% (additive, so −75% together). Breaking an item returns 50% of its value as mana. Per-point attribute costs were not found in the sources checked.

| Item | Base cost | Built-in | Max attack | Max to-hit | Max defence | Max movement | Max resistance | Max spell skill | Max spell save |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sword | 100 | — | +3 | +3 | +3 | — | — | +10 | — |
| Mace | 100 | — | +4 | +3 | +1 | — | — | +10 | — |
| Axe | 100 | — | +6 | +2 | — | — | — | +10 | — |
| Bow | 100 | — | +6 | +3 | +3 | — | — | +10 | — |
| Staff | 300 | — | +6 | +3 | +3 | — | — | +20 | −4 |
| Wand | 200 | — | +2 | +1 | — | — | — | +10 | −2 |
| Shield | 100 | +2 vs ranged (Large Shield) | — | — | +6 | +4 | +6 | — | — |
| Chain Mail | 100 | +1 defence | — | — | +6 | +4 | +6 | — | — |
| Plate Mail | 300 | +2 defence | — | — | +6 | +4 | +6 | — | — |
| Jewelry (amulet, ring, cloak, gauntlet, helm, orb) | 50 | — | +4 | +2 | +4 | +3 | +6 | +15 | −4 |

Staffs and wands can also carry spell charges (manual: up to 4 and 3). Known 1.31 bugs: spell charges can be added to any weapon as a free fifth power; pregenerated mail lacks its built-in defence; the forge never offers Merging, whose ITEMPOW record needs 22 Nature books (ReMoM ItemMake.c). Enchant Item lists only powers costing 200 or less, Create Artifact up to 10,000 (ReMoM ItemMake.c, max\_power\_cost).

## Spell powers for items

Books = spellbooks of that realm needed to choose the power.

| Power | Realm | Books | Cost | Allowed on | Effect if not as the spell |
| --- | --- | --- | --- | --- | --- |
| Bless | Life | 2 | 200 | Jewelry, armour | — |
| Endurance | Life | 2 | 200 | Jewelry, armour | — |
| Holy Avenger | Life | 3 | 500 | Sword, mace, axe | Dispel Evil and protection from evil |
| Righteousness | Life | 4 | 500 | Jewelry, armour | — |
| Invulnerability | Life | 5 | 1,200 | Jewelry, armour | — |
| Planar Travel | Life | 5 | 500 | Jewelry, physical weapons | — |
| True Sight | Life | 6 | 500 | Jewelry | — |
| Lion Heart | Life | 6 | 1,000 | Jewelry | — |
| Cloak of Fear | Death | 2 | 200 | Jewelry, armour | — |
| Death | Death | 3 | 400 | Any weapon | Resist at −3 or die |
| Power Drain | Death | 4 | 500 | Any weapon | Enemy wizard loses 2–20 mana per hit |
| Wraithform | Death | 4 | 1,200 | Jewelry, armour | — |
| Vampiric | Death | 5 | 800 | Sword, mace, axe | Life Drain |
| Flaming | Chaos | 2 | 300 | Any weapon | +3 attack |
| Destruction | Chaos | 5 | 1,000 | Any weapon | Resist or be disintegrated |
| Lightning | Chaos | 5 | 800 | Any weapon | Armour Piercing |
| Chaos | Chaos | 6 | 2,000 | Any weapon except wand | Half attack strength, defence ignored |
| Stoning (Petrifying) | Nature | 2 | 150 | Any weapon | Resist at −1 or be stoned |
| Resist Elements | Nature | 2 | 100 | Anything | — |
| Water Walking | Nature | 2 | 100 | Jewelry | — |
| Giant Strength | Nature | 3 | 300 | Sword, mace, axe | +2 attack |
| Pathfinding | Nature | 3 | 200 | Jewelry | — |
| Elemental Armour | Nature | 4 | 500 | Anything | — |
| Regeneration | Nature | 6 | 1,500 | Jewelry | — |
| Resist Magic | Sorcery | 2 | 200 | Anything | — |
| Flight | Sorcery | 3 | 200 | Jewelry | — |
| Guardian Wind | Sorcery | 3 | 400 | All but staff, bow, wand | — |
| Invisibility | Sorcery | 5 | 1,000 | Jewelry | — |
| Magic Immunity | Sorcery | 5 | 700 | Anything | — |
| Phantasmal | Sorcery | 6 | 1,500 | Any weapon | Illusion attack |
| Haste | Sorcery | 7 | 2,000 | Physical weapons | — |

Merchants offer items for gold (Charismatic halves the price; offer chance 2% per turn +1% per 25 fame, cap 10%). The ITEMMAKE utility could edit the 250 predefined treasure items; item value sets how strong the guards of the site holding it are.
