# UI inventory

Every screen, control, dialog and animation of v1.31 that a remake must provide (UI-06). Hotkeys in brackets; right-click on any element opens help. Sources: the [1994 manual](https://ftp.matrixgames.com/pub/MasterOfMagicClassic/manual.pdf) (screens and buttons), ReMoM screen code ([MainMenu.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MainMenu.c), [MainScr.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/MainScr.c), [Settings.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/Settings.c), [AdvsrScr.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/AdvsrScr.c), [CONQUEST.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/CONQUEST.c), [SCORE.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/SCORE.c)).

## Screens

| Screen | Opened from | Controls and actions |
| --- | --- | --- |
| Intro | Program start | Logos and intro animation; any key or click skips |
| Main menu | After intro | Continue \[C\], Load Game \[L\], New Game \[N\], Hall of Fame \[H\], Quit to DOS \[Q\] |
| New game options | New Game | Difficulty, Opponents, Land Size, Magic (each click cycles values), OK, Cancel \[Esc\] |
| Wizard select | Options OK | 14 premade portraits, Custom; then name entry |
| Custom wizard | Custom | Portrait (14), name (10 chars), 5 book rows (click to add/remove), 18 retorts (greyed when not allowed), picks left counter, OK |
| Starting spells | Wizard OK (2+ books) | Per realm and rarity, pick the guaranteed spells; OK |
| Race select | Spells OK | 9 Arcanus races, 5 Myrror races (Myrran only), race help |
| Banner select | Race | 5 banner colours |
| Main (overland) map | Game start | Top bar Game, Spells, Armies, Cities, Magic, Info, Plane; minimap; gold, mana and food per turn; unit panel with Done \[D\], Wait \[W\], Patrol, Build \[B\] / Purify / Meld; Next Turn; map scroll with arrows, Home, End, PgUp, PgDn; Continue save \[F10\]; advisors \[F1–F9\] |
| Game menu | Game | Load, Save, Settings, Quit to DOS, OK |
| Load / Save | Game menu | 8 named slots, Load or Save, OK, Esc |
| Settings | Game menu | 19 toggles in 4 groups, OK |
| City | Click own city | Population row (drag farmers/workers), resources, building grid (right-click sell), garrison (up to 9), enchantments (click to cancel own), catchment map, Buy \[B\], Change \[C\], OK \[O\], Esc |
| Production list | Change | Buildings and units allowed, cost and turns; OK, Cancel |
| Enemy city view | Click enemy or neutral city | Name, size, race, visible buildings and garrison (as scouted) |
| Outpost view | Click outpost | Houses (of 10), race |
| Spellbook (overland) | Spells | Pages by category, page flip, cost and turns to cast; click to cast; Esc |
| Spellbook (combat) | Combat Spell \[S\] | Combat spells only, costs with range multiplier, remaining skill |
| Mana adder | Spells with + cost | Slider for extra mana, OK |
| Magic | Magic | Mana, Research, Skill sliders with locks; reserves and per-turn values; casting skill and current spell; wizard portraits with gems (click to talk, right-click Mirror); overland enchantments list (click own to cancel); Alchemy \[A\]; OK \[O\] |
| Alchemy | Magic → Alchemy | Gold ↔ mana direction, amount slider, OK, Cancel |
| Research | New spell to choose | Up to 8 spells with research cost and description; pick one |
| Diplomacy | Click wizard on Magic | Portrait with mood animation, dialogue; Propose Treaty, Threaten / Break Treaty, Offer Tribute, Exchange Spells, Good Bye |
| Armies | Armies | All units of the wizard with upkeep, Up/Down scroll \[U, D\], hero portraits, Items \[I\], OK \[O\] |
| Items | Armies → Items | Hero slots, vault (4), anvil (destroy for 50% mana), Alchemy \[A\], OK \[O\] |
| Item designer | Enchant Item or Create Artifact | Item type (10), appearance, name, attribute and power lists by page \[B, F\], spell charge picker, cost, OK, Esc |
| Cities | Cities | All cities with population, production item and turns; click to open city; Up/Down, OK |
| Unit info | Right-click unit | Stats, figures, experience, abilities and enchantments (click own to dispel), Dismiss, OK |
| Hero detail | Right-click hero | Stats, level, abilities, items |
| Surveyor \[F1\] | Info | Tile terrain, specials, max city size or reason a city is not allowed, Cancel \[C\] |
| Cartographer \[F2\] | Info | Full map of one plane, toggle plane |
| Apprentice \[F3\] | Info | Known spells by realm |
| Historian \[F4\] | Info | Power graph for all wizards since turn 1 |
| Astrologer \[F5\] | Info | Bars for army strength, magic power and spell research per wizard |
| Chancellor \[F6\] | Info | Scrolling report of this turn's events |
| Tax Collector \[F7\] | Info | Tax rate list (0–3 gold), gold and food breakdown |
| Grand Vizier \[F8\] | Info | Toggle automatic city production |
| Mirror \[F9\] | Info or right-click portrait | Books, retorts, gold, mana, fame, heroes, personality and objective (AI) |
| Combat | Battle start | Battlefield, unit panel; Spell \[S\], Wait \[W\], Done \[D\], Flee \[F\], Auto \[A\], Info; Esc |
| Combat info | Combat Info | Active combat and city enchantments, node, terrain effects |
| Combat results | Battle end | Winner, units lost, fame, gold and population taken, buildings destroyed |
| Hall of Fame | Main menu or game end | 10 best: name, race, score as % of 8,000 |
| Score | Game end | Points for spells, population, wizards defeated, fame, date bonus, Spell of Mastery, difficulty multiplier |

## Dialogs and notifications

| Dialog | Trigger | Choices |
| --- | --- | --- |
| Encounter warning | Moving onto a site | Guardians named (or unknown); Yes / No |
| Treasure scroll | Site cleared | Lists gold, mana, items, spell, prisoner, books, retorts; OK |
| Hero for hire | Hero offer | Hero card, fee; Hire \[H\] / Reject |
| Mercenaries | Mercenary offer | Units, level, price; Hire / Reject |
| Merchant | Merchant offer | Item card, price; Accept \[A\] / Reject |
| Hero level up | End of turn | New level and stats; OK |
| Raze or occupy | City captured | Raze / Occupy (when Raze City setting is on) |
| Upkeep shortfall | Gold or mana short | Warning before buildings are sold or units and enchantments lost |
| Random event | Event fires or ends | Event picture and text; OK |
| New spell learned | Research complete | Spell card; then Research screen |
| Global enchantment cast | Any wizard casts a global | Caster portrait animation |
| Spell of Mastery started | A wizard starts casting it | Portrait and warning |
| Diplomatic proposal | AI initiates | Accept / Reject |
| Outpost / city founded, city grown, building done | End of turn | Listed in Chancellor report |
| Confirm actions | Disband, sell building, cancel enchantment, quit | Yes / No |

## Animations and sound

| Item | Behaviour |
| --- | --- |
| Overland spell casting | Spell-specific animation on target (Spell Animations setting) |
| Summoning | Creature appears in the Summoning Circle with fanfare (Summoning Events) |
| City spells | City-view animation (City Spell Events) |
| Combat | Unit walk, attack, defend animations; missile, spell and wall animations; blood and gibs |
| Wizard conquest | Conqueror approaches, zaps the defeated wizard (CONQUEST.c) |
| Spell of Return | Returning wizard animation |
| Win / lose | Win animation; lose animation; Spell of Mastery loss cinematic |
| Music | Background music and event music (separate toggles); sound effects toggle |
