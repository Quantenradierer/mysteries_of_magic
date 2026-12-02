# Spell reference

All 214 spells of v1.31: 40 per book realm (10 per rarity) plus 14 Arcane. Costs are mana; "8 / 40" means combat / overland casting cost; "+" means extra mana can be added; upkeep is mana per turn for the overland version. Costs are from the original Spellbook supplement, with the 1.31 changes listed in [MOMFAQ v2.3](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT) and the [Fandom wiki](https://masterofmagic.fandom.com/wiki/Time_Stop) applied (marked 1.31). Effects paraphrase the manual's spell descriptions; an overland unit enchantment costs 5× its combat cost, and Evil Omens raises Life and Nature costs by 50% (1.31 code). Per-spell research costs are not listed (they sit in the game's SPELLDAT data file, which no reachable source reproduces); ranges by rarity are common 20–250, uncommon 300–800, rare 880–1,700, very rare 1,850–6,000 ([manual](https://magmap.sourceforge.net/data/mommanual.pdf)).

## Spell ranks (books per realm)

| Books in realm | Common | Uncommon | Rare | Very rare | Research and casting cost cut |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 0 | 0 | — |
| 2 | 5 | 2 | 1 | 0 | — |
| 3 | 6 | 3 | 2 | 1 | — |
| 4 | 7 | 4 | 3 | 2 | — |
| 5 | 8 | 5 | 4 | 3 | — |
| 6 | 9 | 6 | 5 | 4 | — |
| 7 | 10 | 8 | 6 | 5 | — |
| 8 | 10 | 10 | 7 | 6 | 10% |
| 9 | 10 | 10 | 9 | 7 | 20% |
| 10 | 10 | 10 | 10 | 10 | 30% |
| 11 | 10 | 10 | 10 | 10 | 40% |
| 12–13 (via treasure) | 10 | 10 | 10 | 10 | 50% / 60% |

Counts are the spells that become researchable; the guaranteed starting spells chosen at setup come out of them. Source: manual appendix "Spell Ranks"; 12–13 books per [Fandom: Casting Cost](https://masterofmagic.fandom.com/wiki/Casting_Cost).

## Life

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Bless | Common | Unit enchantment | 8 / 40 | 1 | +3 defence and +3 resistance against Death and Chaos attacks and spells |
| Endurance | Common | Unit enchantment | 30 | 1 | +1 movement point |
| Guardian Spirit | Common | Summoning | 80 | 1 | Summons a Guardian Spirit (melds with nodes; Resistance to All +1) |
| Healing | Common | Combat instant | 15 | — | Heals 5 hits of one friendly unit |
| Heroism | Common | Unit enchantment | 20 / 100 | 2 | Unit fights at Elite level; lapses when it reaches Elite by experience |
| Holy Armor | Common | Unit enchantment | 18 / 90 | 2 | +2 defence |
| Holy Weapon | Common | Unit enchantment | 10 / 50 (1.31; book 15 / 75) | 1 | Magic weapons: +1 to-hit, attacks count as magical against Weapon Immunity |
| Just Cause | Common | Global enchantment | 150 | 3 | +10 fame and −1 unrest in every own city |
| Star Fires | Common | Combat instant | 5 (1.31; book 10) | — | 15-strength magic attack on one Death or Chaos fantastic creature |
| True Light | Common | Combat enchantment | 20 | — | Life creatures +1 attack, defence and resistance; Death creatures −1 for the battle |
| Dispel Evil | Uncommon | Combat instant | 25 | — | One Death or Chaos fantastic unit resists at −4 (undead −9) or is destroyed |
| Heavenly Light | Uncommon | City enchantment | 150 | 2 | True Light in every battle at this city |
| Planar Seal | Uncommon | Global enchantment | 500 | 5 | No unit of any wizard can change planes |
| Planar Travel | Uncommon | Unit enchantment | 150 | 5 | Unit's stack can move between planes from any square |
| Plane Shift | Uncommon | Overland instant | 100 | — | Moves one stack to the other plane |
| Prayer | Uncommon | Combat enchantment | 30 | — | Own units +1 to-hit, +1 to-block and +1 resistance for the battle |
| Raise Dead | Uncommon | Combat instant | 35 | — | Returns one normal unit or hero killed in this battle at half hits |
| Resurrection | Uncommon | Overland instant | 250 | — | Brings back one dead hero (chosen from a list) |
| True Sight | Uncommon | Unit enchantment | 20 / 100 | 2 | Sees invisible units; Illusion Immunity |
| Unicorns | Uncommon | Summoning | 250 | 5 | Summons Unicorns |
| Altar of Battle | Rare | City enchantment | 300 | 5 | Normal units built in the city start at Elite |
| Angel | Rare | Summoning | 550 | 15 | Summons an Angel |
| Holy Word | Rare | Combat instant | 60 | — | Every enemy Death or Chaos fantastic unit resists at −2 or is destroyed |
| Incarnation | Rare | Summoning (Torin) | 500 | — | Summons Torin the Chosen as a hero |
| Invulnerability | Rare | Unit enchantment | 40 / 200 | 5 | Weapon Immunity; ignores the first 2 points of damage of each attack |
| Lion Heart | Rare | Unit enchantment | 40 / 200 | 4 | +3 melee, ranged and resistance, +3 hits per figure; immune to fear |
| Mass Healing | Rare | Combat instant | 50 | — | Heals up to 15 hits of every friendly unit |
| Prosperity | Rare | City enchantment | 250 | 2 | +100% gold income in the city (1.31 code, ReMoM City\_Gold\_Production) |
| Righteousness | Rare | Unit enchantment | 40 / 200 | 2 | Immune to Chaos and Death spells and their ranged magic (+30 resistance, 50 defence) |
| Stream of Life | Rare | City enchantment | 300 | 8 | Doubles population growth, removes unrest, fully heals units in the city each turn |
| Arch Angel | Very rare | Summoning | 950 | 20 | Summons an Arch Angel |
| Astral Gate | Very rare | City enchantment | 350 | 5 | City exists on both planes; units can cross planes there |
| Charm of Life | Very rare | Global enchantment | 1,250 | 10 | All own units +25% hits (at least +1) |
| Consecration | Very rare | City enchantment | 400 | 8 | City immune to Death and Chaos spells and curses; removes existing ones |
| Crusade | Very rare | Global enchantment | 1,100 | 10 | Own normal units and heroes +1 experience level |
| High Prayer | Very rare | Combat enchantment | 60 | — | As Prayer with larger bonuses to attack, defence and resistance |
| Holy Arms | Very rare | Global enchantment | 900 | 30 | All own normal units and heroes have Holy Weapon |
| Inspirations | Very rare | City enchantment | 350 | 2 | +100% production in the city |
| Life Force | Very rare | Global enchantment | 1,000 | 10 | Every rival Death spell must resist a strong dispel when cast |
| Tranquility | Very rare | Global enchantment | 1,100 | 10 | Every rival Chaos spell must resist a strong dispel when cast |

## Death

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Black Sleep | Common | Combat unit curse | 15 | — | Target resists or falls asleep: cannot act, easier to hit |
| Cloak of Fear | Common | Unit enchantment | 12 / 60 | 1 | Cause Fear: enemies that fail resistance cannot attack it in melee |
| Dark Rituals | Common | City enchantment | 30 | — | Doubles power from the city's religious buildings; growth −25%; +1 rebel (ReMoM City\_Rebel\_Count) |
| Darkness | Common | Combat enchantment | 25 | — | Death creatures +1 attack, defence and resistance; Life creatures −1 |
| Ghouls | Common | Summoning | 80 | 1 | Summons Ghouls |
| Life Drain | Common | Combat instant | 10+ | — | Drains hits from one unit; extra mana makes it harder to resist; a hero or unit caster heals by the drain, a wizard gains 3 × the drain as casting skill points instead of mana (1.31 bug; ReMoM Apply\_Life\_Drain) |
| Mana Leak | Common | Combat enchantment | 20 | — | Each turn enemy casters and magic shooters lose mana and ammunition |
| Skeletons | Common | Summoning | 25 | — | Summons Skeletons |
| Terror | Common | Combat enchantment | 20 | — | Each turn every enemy unit resists or cannot attack |
| Weakness | Common | Combat unit curse | 5 | — | Target resists or loses 2 melee and ranged strength |
| Berserk | Uncommon | Combat unit enchantment | 30 | — | Doubles melee attack, defence drops to 0 |
| Black Channels | Uncommon | Unit enchantment | 100 | 1 | Makes a normal unit undead with stat bonuses |
| Black Prayer | Uncommon | Combat enchantment | 35 | — | Enemy units lose attack, defence and resistance for the battle |
| Drain Power | Uncommon | Overland instant | 50 | — | Target wizard loses 10–200 mana (sum of ten 1d20, capped at its reserve; ReMoM Apply\_Drain\_Power; Fandom's 50–150 is not the 1.31 code) |
| Lycanthropy | Uncommon | Unit enchantment | 180 | 5 | Turns a normal unit into Werewolves |
| Night Stalker | Uncommon | Summoning | 250 | 1 | Summons a Night Stalker |
| Possession | Uncommon | Combat unit curse | 30 | — | Target resists or fights for the caster for the rest of the battle |
| Shadow Demons | Uncommon | Summoning | 325 | 7 | Summons Shadow Demons |
| Subversion | Uncommon | Overland instant | 100 | — | Every other wizard's relation with the target wizard drops by 25 (1.31 bug: an AI caster's own relation drops too; ReMoM Apply\_Subversion) |
| Wall of Darkness | Uncommon | City enchantment | 40 / 200 | 5 | Dark walls: attackers outside cannot see or shoot into the city |
| Black Wind | Rare | Overland instant | 200 | — | Every unit in the target stack resists or dies |
| Cloud of Shadow | Rare | City enchantment | 150 | 3 | Darkness in every battle at this city |
| Cursed Lands | Rare | City curse | 250 | 2 | Halves the city's production and adds 1 rebel (ReMoM City\_Production\_Production, City\_Rebel\_Count) |
| Evil Presence | Rare | City curse | 100 | 2 | Religious buildings give no unrest relief unless the owner has Death books; 1.31 bug: their power is not reduced (ReMoM City\_Mana\_Production) |
| Famine | Rare | City curse | 200 | 5 | Halves farmer food and maximum size, +25% unrest; outpost shrink +10% |
| Warp Node | Rare | Node curse | 75 | — | Owner gets no power from the node and loses 5 power per turn (ReMoM Players\_Update\_Magic\_Power) |
| Wrack | Rare | Combat enchantment | 40 | — | Each turn every enemy figure resists or loses 1 hit |
| Wraiths | Rare | Summoning | 500 | 5 | Summons Wraiths |
| Wraithform | Rare | Unit enchantment | 30 / 150 | 3 | Non-corporeal and Weapon Immunity |
| Zombie Mastery | Rare | Global enchantment | 800 | 8 | Dead normal units of a battle the caster wins rise as Zombies for the caster |
| Animate Dead | Very rare | Combat instant | 50 | — | Raises a dead unit of this battle as undead under the caster |
| Cruel Unminding | Very rare | Overland instant | 150 | — | Target wizard permanently loses part of its casting skill |
| Death Knights | Very rare | Summoning | 600 | 8 | Summons Death Knights |
| Death Spell | Very rare | Combat instant | 50 | — | Every enemy unit resists or dies |
| Death Wish | Very rare | Overland instant | 500 | — | Every unit owned by rival wizards resists or dies |
| Demon Lord | Very rare | Summoning | 900 | 15 | Summons a Demon Lord |
| Eternal Night | Very rare | Global enchantment | 1,000 | 15 | Darkness in every battle on both planes (True Light cities exempt) |
| Evil Omens | Very rare | Global enchantment | 1,100 | 10 | Life and Nature spells cost 50% more (1.31 code applies it to every wizard, caster included) |
| Pestilence | Very rare | City curse | 350 | 5 | City loses population each turn and gains unrest; outpost shrink +10% |
| Word of Death | Very rare | Combat instant | 40 | — | One unit resists at a large penalty or dies |

Animated undead cost 50% more upkeep than the creature did alive (1.31).

## Chaos

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Corruption | Common | Overland instant (terrain) | 40 | — | Square produces nothing until purified |
| Disrupt | Common | Combat instant (walls) | 15 | — | Breaches one section of stone city wall |
| Eldritch Weapon | Common | Unit enchantment | 15 / 75 | 1 | Magic weapons; defenders hit by it get −1 to-block |
| Fire Bolt | Common | Combat instant | 5+ | — | Fire attack on one unit, strength = mana spent |
| Fire Elemental | Common | Combat summoning | 20 | — | Summons a Fire Elemental for this battle |
| Hell Hounds | Common | Summoning | 40 | 1 | Summons Hell Hounds |
| Shatter | Common | Combat unit curse | 15 | — | Normal unit resists or its attacks drop to 1 |
| Wall of Fire | Common | City enchantment | 30 / 150 | 2 | Fire walls damage enemy units that cross into the city |
| Warp Creature | Common | Combat unit curse | 18 | — | Target resists or has attack, defence or resistance halved (a random one not yet warped; 1.31 bug: a fourth human cast on a fully warped unit that fails to resist hangs the game, ReMoM Apply\_Warp\_Creature) |
| Warp Wood | Common | Combat instant | 10 | — | A unit with wooden missile weapons loses all its ammunition |
| Chaos Channels | Uncommon | Unit enchantment (permanent) | 50 | — | Random permanent mutation: demon wings (flying), demon skin (+3 defence) or fire breath |
| Chimeras | Uncommon | Summoning | 350 | 10 | Summons Chimeras |
| Doom Bat | Uncommon | Summoning | 300 | 8 | Summons a Doom Bat |
| Fire Giant | Uncommon | Summoning | 150 | 3 | Summons a Fire Giant |
| Fireball | Uncommon | Combat instant | 15+ | — | Fire attack on every figure of one unit, strength = mana spent |
| Flame Blade | Uncommon | Unit enchantment | 25 / 125 | 2 | +2 melee, missile and thrown; magic weapons |
| Gargoyles | Uncommon | Summoning | 200 | 5 | Summons Gargoyles |
| Immolation | Uncommon | Unit enchantment | 30 / 150 | 2 | Immolation: fire damage to the enemy unit in melee |
| Lightning Bolt | Uncommon | Combat instant | 10+ | — | Armour-piercing lightning on one unit, strength = mana spent |
| Raise Volcano | Uncommon | Overland instant (terrain) | 200 | — | Turns a square into a volcano (power for the caster; may destroy a city building) |
| Chaos Rift | Rare | City curse | 300 | 10 | Each turn lightning strikes units in the city and may destroy buildings |
| Chaos Spawn | Rare | Summoning | 500 | 12 | Summons Chaos Spawn |
| Doom Bolt | Rare | Combat instant | 40 | — | 10 damage to one unit, no defence or resistance |
| Efreet | Rare | Summoning | 550 | 15 | Summons an Efreet |
| Fire Storm | Rare | Overland instant | 250 | — | Fire attack on every unit in the target stack |
| Flame Strike | Rare | Combat instant | 60 | — | Fire attack on every enemy unit |
| Magic Vortex | Rare | Combat summoning | 50 | — | Creates a vortex that moves and damages units in its path |
| Metal Fires | Rare | Combat enchantment | 40 | — | Own normal units +1 melee and missile; magic weapons |
| Warp Lightning | Rare | Combat instant | 35 | — | Series of armour-piercing strikes of falling strength on one unit |
| Warp Reality | Rare | Combat enchantment | 50 | — | All non-Chaos units −2 to-hit |
| Armageddon | Very rare | Global enchantment | 1,250 | 40 | Random volcanoes appear each turn; +2 rebels in every rival city, replacing its building unrest relief (ReMoM City\_Rebel\_Count) |
| Call Chaos | Very rare | Combat instant | 75 | — | Random chaos effect on every enemy unit (heal, channels, warp, fire or doom bolt, disintegrate) |
| Call the Void | Very rare | Overland instant | 500 | — | Damages a city's units, buildings and population and corrupts its land |
| Chaos Surge | Very rare | Global enchantment | 1,000 | 40 | Chaos creatures on all battlefields +2 melee and ranged attack (ReMoM COMBINIT.c) |
| Disintegrate | Very rare | Combat instant | 50 | — | Destroys one unit whose resistance is below 10 |
| Doom Mastery | Very rare | Global enchantment | 1,100 | 15 | Normal units built in the caster's cities gain Chaos Channels |
| Great Drake | Very rare | Summoning | 900 | 30 | Summons a Great Drake |
| Great Wasting | Very rare | Global enchantment | 1,000 | 20 | Corrupts squares near rival cities each turn; +1 rebel in every rival city, replacing its building unrest relief |
| Hydra | Very rare | Summoning | 650 | 14 | Summons a Hydra |
| Meteor Storms | Very rare | Global enchantment | 900 | 10 | Each turn damages units outside cities and destroys rival buildings |

Armageddon adds 2 unrest in each enemy city; Great Wasting also causes unrest (1.31 reduced both). In 1.31 only the human player's Chaos Surge takes effect, and then for every Chaos unit in the battle (bug; [Fandom](https://masterofmagic.fandom.com/wiki/Chaos_Surge); ReMoM COMBINIT.c). ReMoM's Create\_Unit gives Chaos Channels to new normal units while Chaos Surge, not Doom Mastery, is active, and no other code reads Doom Mastery; ReMoM does not mark this, so verify in 1.31.

## Nature

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Earth Lore | Common | Overland instant (reveal map) | 20 | — | Reveals the map around a chosen square |
| Earth to Mud | Common | Combat instant | 15 | — | Turns an area to mud: movement costs all remaining points |
| Giant Strength | Common | Unit enchantment | 8 / 40 | 1 | +1 melee and thrown strength |
| Resist Elements | Common | Unit enchantment | 5 / 25 | 1 | +3 defence and +3 resistance against Chaos and Nature (fire, cold, lightning, stoning) |
| Sprites | Common | Summoning | 100 | 3 | Summons Sprites |
| Stone Skin | Common | Unit enchantment | 10 / 50 | 1 | +1 defence |
| Wall of Stone | Common | City enchantment (permanent) | 50 | — | Builds stone city walls |
| War Bears | Common | Summoning | 70 | 2 | Summons War Bears |
| Water Walking | Common | Unit enchantment | 50 | 1 | Stack can cross water squares |
| Web | Common | Combat unit curse | 10 | — | Holds the target until it breaks free; webbed units cannot fly |
| Basilisk | Uncommon | Summoning | 325 | 7 | Summons a Basilisk |
| Change Terrain | Uncommon | Overland instant (terrain) | 50 | — | Changes desert, forest, hills, swamp or volcano to the next terrain type (e.g. to grassland) |
| Cockatrices | Uncommon | Summoning | 275 | 8 | Summons Cockatrices |
| Cracks Call | Uncommon | Combat instant | 20 | — | Non-flying target resists or falls into a crevasse and is destroyed (items lost) |
| Giant Spiders | Uncommon | Summoning | 200 | 4 | Summons Giant Spiders |
| Ice Bolt | Uncommon | Combat instant | 10+ | — | Cold attack on one unit, strength = mana spent |
| Nature's Cures | Uncommon | Overland instant | 50 | — | Heals every own unit fully |
| Nature's Eye | Uncommon | City enchantment | 75 | 1 | City sees 5 squares around it |
| Pathfinding | Uncommon | Unit enchantment | 50 | 1 | Stack moves 1 MP per land square |
| Transmute | Uncommon | Overland instant (minerals) | 60 | — | Switches a mineral to its pair (coal↔gems, iron↔gold, silver↔mithril) |
| Earth Elemental | Rare | Combat summoning | 60 | — | Summons an Earth Elemental for this battle |
| Earthquake | Rare | Overland instant | 200 | — | Destroys buildings in a city and damages its units |
| Elemental Armor | Rare | Unit enchantment | 35 / 175 | 5 | +10 defence and +10 resistance against Chaos and Nature |
| Gaia's Blessing | Rare | City enchantment | 300 | 3 | More food and production from forests, growth, purifies corruption, outpost growth +20% |
| Gorgons | Rare | Summoning | 600 | 15 | Summons Gorgons |
| Ice Storm | Rare | Overland instant | 200 | — | Cold attack on every unit in the target stack |
| Iron Skin | Rare | Unit enchantment | 40 / 200 | 5 | +5 defence |
| Move Fortress | Rare | Overland instant | 200 | — | Moves the Wizard's Fortress (and capital) to another own city |
| Petrify | Rare | Combat instant | 35 | — | Target resists or is turned to stone |
| Stone Giant | Rare | Summoning | 450 | 9 | Summons a Stone Giant |
| Behemoth | Very rare | Summoning | 700 | 15 | Summons a Behemoth |
| Call Lightning | Very rare | Combat enchantment | 60 | — | Each turn lightning strikes random enemy units |
| Colossus | Very rare | Summoning | 800 | 17 | Summons a Colossus |
| Earth Gate | Very rare | City enchantment | 250 | 5 | Units move in one turn between any two own cities with Earth Gate on the plane |
| Entangle | Very rare | Combat enchantment | 50 | — | Enemy units lose most of their movement |
| Great Wyrm | Very rare | Summoning | 1,000 | 20 | Summons a Great Wyrm |
| Herb Mastery | Very rare | Global enchantment | 1,000 | 10 | Fully heals every own living unit each turn |
| Nature's Awareness | Very rare | Global enchantment | 800 | 7 | Reveals the whole map of both planes |
| Nature's Wrath | Very rare | Global enchantment | 1,250 | 20 | Rivals casting Chaos or Death spells are punished (earthquakes or fire storms on their cities) |
| Regeneration | Very rare | Unit enchantment | 60 / 300 | 10 | Regeneration ability |

Gaia's Blessing cannot raise a city above 25 (1.31).

## Sorcery

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Confusion | Common | Combat unit curse | 15 | — | Target resists or acts randomly each turn |
| Counter Magic | Common | Combat enchantment | 10+ | — | Every enemy combat spell must beat a dispel of the mana invested (pool shrinks as it works) |
| Dispel Magic True | Common | Combat or overland dispel | 10+ | — | Dispels enchantments on a target at 3× the mana spent |
| Floating Island | Common | Summoning | 50 | 5 (manual Table J; Spellbook says 1) | Summons a Floating Island transport |
| Guardian Wind | Common (1.31; was uncommon) | Unit enchantment | 10 / 50 (1.31; book 18 / 90) | 1 | Missile Immunity |
| Nagas | Common | Summoning | 100 | 2 | Summons Nagas |
| Phantom Warriors | Common | Combat summoning | 10 | — | Summons illusionary Phantom Warriors for this battle |
| Psionic Blast | Common | Combat instant | 10+ | — | Illusion attack on one unit, strength = mana spent |
| Resist Magic | Common | Unit enchantment | 5 / 25 | 1 | +5 resistance |
| Word of Recall | Common | Overland instant | 20 | — | Returns one unit to the fortress city |
| Aura of Majesty | Uncommon | Global enchantment | 400 | 5 | Every wizard's relation with the caster improves each turn |
| Blur | Uncommon (new in 1.31, replaces Guises) | Combat enchantment | 25 | — | Enemy attacks against own units may miss |
| Disenchant True | Uncommon | Overland instant (area dispel) | 50+ | — | Dispels all enemy enchantments on a square at 3× the mana spent |
| Enchant Road | Uncommon | Overland instant | 100 | — | Roads in a 5 × 5 area cost 0 movement |
| Flight | Uncommon (1.31; Spellbook lists common) | Unit enchantment | 25 / 125 | 1 | Flying; 3 movement |
| Phantom Beast | Uncommon | Combat summoning | 35 | — | Summons an illusionary Phantom Beast for this battle |
| Spell Blast | Uncommon | Overland instant | 50+ | — | Cancels the spell a rival is casting by paying mana equal to its progress |
| Spell Lock | Uncommon | Unit enchantment | 20 / 100 | 1 | Unit's enchantments cannot be dispelled |
| Vertigo | Uncommon | Combat unit curse | 25 | — | Target resists or loses to-hit and defence |
| Wind Mastery | Uncommon | Global enchantment | 400 | 10 | Own ships move faster, rivals' ships slower |
| Air Elemental | Rare | Combat summoning | 50 | — | Summons an Air Elemental for this battle |
| Banish | Rare | Combat instant | 20+ | — | Fantastic unit resists (penalty grows with mana) or is destroyed |
| Disjunction True | Rare | Overland instant | 100+ | — | Dispels one global enchantment at 3× the mana spent |
| Haste | Rare | Combat unit enchantment | 50 | — | Doubles movement and attacks per turn |
| Invisibility | Rare | Unit enchantment | 35 / 175 | 10 | Invisible: enemies −10% to-hit; ranged only from adjacent |
| Magic Immunity | Rare | Unit enchantment | 50 / 250 | 5 | Magic Immunity |
| Mind Storm | Rare | Combat unit curse | 35 | — | Target loses 5 attack, defence and resistance (no resistance roll) |
| Stasis | Rare | Combat unit curse | 250 | — | Target resists or is frozen; it must resist at −5 each turn to break free |
| Storm Giant | Rare | Summoning | not verified (Spellbook scan unreadable) | 10 | Summons a Storm Giant |
| Wind Walking | Rare | Unit enchantment | 250 | 10 (1.31; book 20) | Wind Walking: the whole stack flies overland |
| Creature Binding | Very rare | Combat unit curse | 70 | — | Fantastic creature resists or fights for the caster |
| Djinn | Very rare | Summoning | 650 | 17 | Summons a Djinn |
| Flying Fortress | Very rare | City enchantment | 500 | 25 | City floats: only flying units can attack it |
| Great Unsummoning | Very rare | Overland instant | 1,000 | — | Every rival summoned creature resists or is destroyed |
| Mass Invisibility | Very rare | Combat enchantment | 80 | — | All own units invisible for the battle |
| Sky Drake | Very rare | Summoning | 1,000 | 25 | Summons a Sky Drake |
| Spell Binding | Very rare | Overland instant (steal global) | 1,000 | As the stolen enchantment | Takes over one rival global enchantment after a dispel contest |
| Spell Ward | Very rare | City enchantment | 350 | 5 | City immune to spells of one chosen realm |
| Suppress Magic | Very rare | Global enchantment | not verified (Spellbook scan reads 50) | 40 | Every rival spell must resist a strong dispel when cast |
| Time Stop | Very rare | Global enchantment | 1,500 | 200 (1.31 code; book 150) | Only the caster acts; costs 200 mana per turn until cancelled or mana runs out |

The rarity moves of Guardian Wind, Blur and Flight follow MOMFAQ's 1.31 change list; Flight's move to uncommon is inferred from the 10-per-rarity rule. Dispel Magic True, Disenchant True and Disjunction True dispel at 3× the mana spent (1.31).

## Arcane

| Spell | Rarity | Type | Cost | Upkeep | Effect |
| --- | --- | --- | --- | --- | --- |
| Dispel Magic | Common | Combat or overland dispel | 10+ | — | Dispels enchantments on a target; chance = mana / (mana + spell cost) |
| Magic Spirit | Common | Summoning | 30 | 1 | Summons a Magic Spirit (scout; melds with nodes) |
| Spell of Return | None (known by all, no research) | Special | 1,000 | — | Re-creates a banished wizard's fortress in a chosen own city |
| Summoning Circle | Common | Overland instant (move circle) | 50 | — | Moves the Summoning Circle to another own city |
| Detect Magic | Uncommon | Global enchantment | 200 | 5 | Shows rivals' current spells and enchantments |
| Disenchant Area | Uncommon | Overland instant (area dispel) | 50+ | — | Dispels all enemy enchantments on a square and its units |
| Enchant Item | Uncommon | Item creation (powers ≤ 200) | Item cost | — | Opens the item designer, powers costing ≤ 200 only |
| Recall Hero | Uncommon | Combat instant | 20 | — | Returns one hero from the battle to the fortress |
| Summon Hero | Uncommon | Summoning | 300 | — | A random eligible non-champion hero joins free |
| Awareness | Rare | Global enchantment | 500 | 3 | All cities on both planes become visible |
| Create Artifact | Rare | Item creation (any cost) | Item cost | — | Opens the item designer with all powers |
| Disjunction | Rare | Overland instant (dispel global) | 200+ (1.31; book 100+) | — | Dispels one global enchantment |
| Summon Champion | Rare | Summoning | 750 | — | A random champion (or Mystic X) joins free |
| Spell of Mastery | Very rare | Special (victory) | 5,000 | — | On completion banishes every other wizard: victory |

Spell of Return cost per [Fandom: Spell of Return](https://masterofmagic.fandom.com/wiki/Spell_of_Return); the manual gives both 100 and 1,000. Spell of Mastery research per the manual: 60,000 base, less research already spent.
