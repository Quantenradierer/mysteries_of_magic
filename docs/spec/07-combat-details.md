# Combat details

Tactical combat in v1.31: battlefield, deployment, turn order, rolls, rewards and computer play. Source: ReMoM [Combat.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Combat.c) and [Combat.h](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Combat.h) unless a row says otherwise; [MOMFAQ](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT) and the [LP ranged-magic notes](https://lparchive.org/Master-of-Magic/Update%2078/) for the rest.

## Battlefield

| Item | Rule |
| --- | --- |
| Grid | 21 × 22 cells, isometric, 32 × 16 pixels per cell; distance = larger of x and y difference |
| Environments | enemy stack, enemy city, encounter site (lair, tower, node) |
| Terrain | built from the contested square: trees, rocks, hills, water cells; roads and enchanted roads drawn in cities |
| City | 4 × 4 cell city area with buildings as obstacles; walls on its perimeter with City Walls (+3 defence inside, breachable), Wall of Fire (fire damage to units crossing in), Wall of Darkness (blocks ranged fire from outside unless True Sight) |
| Central structure | city buildings, tower, node (Chaos node animated), or lair entrance |
| Ocean square | only flying, swimming and sailing units deploy; others cannot fight and sink with a lost ship |
| Ambient effects | Cloud of Shadow and Eternal Night give Darkness, Heavenly Light gives True Light; a node aura gives the node's realm creatures +2 melee, ranged, defence and resistance; the 50-point fizzle rule applies only in a battle on the node square itself (WLD-14) |
| Unit cap | 9 units per side at start; combat summons only while the side has fewer than 9 |

## Deployment

| Rule | Value |
| --- | --- |
| Slots | 12 per side: 3 rows × 4 columns |
| Order | melee units fill the front row first, ranged units fill the back rows |
| Too many shooters | with more than 5 ranged units, the ranged units with the best melee move to the front until 4 stand there |
| Defender | deploys in the centre (city area), skipping wall corners and the central structure |
| Attacker | deploys at the far edge facing the defender |
| Undeployable | land units on an ocean square stay out of the battle |

## Turn order and actions

| Rule | Value |
| --- | --- |
| Order | each combat turn the defender acts first, then the attacker; turn limit 50, then the defender wins |
| Actions | move, melee, ranged, special attack, cast (wizard once per turn; each hero or caster unit once per turn), wait, done, flee, auto |
| Melee or ranged attack | melee costs half the unit's full movement (rounded up); a ranged attack removes 10 movement points, which ends the turn of any unit with 10 or fewer (1.31 bug: faster shooters can fire again; ReMoM Battle\_Unit\_Attack) |
| Teleport | costs 1 movement point (MOMFAQ manual correction) |
| Auto | the AI takes over the human side until toggled off |
| Strategic Combat Only | all the human's battles resolved without the tactical screen by the strategic formula, as every AI-versus-AI battle is (CMB-30; ReMoM Strategic\_Combat) |

## Rolls

| Roll | Rule |
| --- | --- |
| Hit | per attack point 1d10 ≥ 8 − to-hit, or 10 (30% base, 10% minimum) |
| Block | per shield 1d10 ≥ 8 − to-block (30% base) |
| Defender's to-block | also subtracted from the attacker's melee to-hit (1.31 bug, counted twice) |
| Range | missile and boulder −10% per full 3 cells; Long Range caps at −10%; magic ranged none |
| Invisible target | ranged attacks need an adjacent attacker; adjacent enemies reveal invisible units |
| Resistance | 1d10 > resistance + modifier fails; Charmed +30; Magic Immunity +30 vs Nature/Chaos/Death; Righteousness +30 vs Chaos/Death; Elemental Armor +10 or Resist Elements +3 vs Chaos/Nature; Bless +3 vs Chaos/Death; Resist Magic +5 |
| Leadership, Prayermaster, Holy Bonus, Resistance to All | best value on each side applies to all its units |

## Ammunition

| Shooter | Shots per battle |
| --- | --- |
| Normal missile and boulder units | per unit data (Units & races tab) |
| Normal units with magic ranged attacks, Sprites, Storm Giant | 4 |
| Shadow Demons, Demon Lord | 8 |
| Djinn, Efreet, heroes with magic ranged attacks | 3 mana from own pool per shot |

41 units have magic ranged attacks (21 normal, 6 fantastic, 14 heroes); Righteousness gives 50 defence against Chaos ranged magic only.

## Rewards and losses

| Result | Rule |
| --- | --- |
| Experience | 2 XP per enemy unit killed (and per undead or zombie raised) to each surviving normal unit and hero of the winner, plus Torin |
| Fame | +1 if 4 or more enemy units died (loser −1 if its fame > 20); +1 for killing a unit costing 600+; −(level + 1) / 2 per hero lost |
| Items | items of fallen heroes go to the winner (up to 18 per battle); heroes removed by Banish, Cracks Call, Disintegrate, Dispel Evil, Holy Word or Unsummon lose their items |
| Undead | Create Undead victims and, with Zombie Mastery, dead normal units of the loser (not heroes) rise for the winner while it has fewer than 9 units |
| Flee | Intro and Easy: human units flee unharmed; otherwise each fleeing normal or summoned unit survives on 1d2 = 1 (50%) and each hero unless 1d4 = 1 (75%); Black Sleep, Confusion and an unbroken Web mean loss; attackers return to their starting square, defenders scatter to free adjacent squares or are lost (ReMoM Retreat\_From\_Combat) |
| City | captured cities yield gold and lose buildings and population (results screen); the Raze City setting asks whether to raze |

## Computer combat play

| Step | Rule |
| --- | --- |
| Spell choice | build the castable combat-spell list within mana and range cost, score each by mode (attacking or defending), enemy realm threats, damaged or webbed units, then cast the best |
| Targeting | dedicated pickers for Healing, Warp Wood, Warp Creature, Disintegrate, Dispel Magic, Holy Word, Darkness and True Light |
| Unit targets | each unit scores enemy targets by expected damage and value; ranged units shoot, melee units close in |
| Retreat | the AI flees when its side is clearly beaten (AI\_Retreat\_Check) |
| Raze | the AI razes or keeps a captured city by checking race tension and value (Raze\_Check) |
