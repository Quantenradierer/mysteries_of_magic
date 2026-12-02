# Traceability

Each requirement group maps to the reference data that fixes its numbers, the source those numbers come from, and its acceptance tests. Source keys: Manual = [1994 manual](https://magmap.sourceforge.net/data/mommanual.pdf); FAQ = [MOMFAQ v2.3](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT); SW = [StrategyWiki](https://strategywiki.org/wiki/Master_of_Magic/Table_of_Contents); Fandom = Master of Magic Wiki pages listed in the main tab; LP = [Let's Play mechanics corner](https://lparchive.org/Master-of-Magic/Update%2075/) (updates 75–79); ReMoM = [1.31 reconstruction](https://github.com/jbalcomb/ReMoM) source files.

| Requirements | Reference tab and table | Source | Tests |
| --- | --- | --- | --- |
| SET-01 | UI inventory: Screens | ReMoM MainMenu.c; Manual | AT-SET-01, 02 |
| SET-02 – SET-06 | Main §2.2 table | Manual; ReMoM INITGAME.c (gold) | AT-SET-03 – 07 |
| SET-07 – SET-12, SET-16 | Main §2.3 Retorts; Spell reference: Spell ranks | Manual; SW; Fandom retort pages; FAQ §10.13 | AT-SET-08 – 14 |
| SET-13 – SET-15 | Units & races: Races | Manual; ReMoM MAPGEN.c | AT-SET-15 – 17 |
| WLD-01 – WLD-08 | Main §3.2 Terrain; World & encounters: World constants | Manual; ReMoM MOX\_DEF.h; LP 75 | AT-WLD-01 – 06 |
| WLD-09 – WLD-10, WLD-30 | World & encounters: Terrain specials | Manual; LP 75 | AT-WLD-07, 17 |
| WLD-11 – WLD-15, WLD-24, WLD-25 | World & encounters: World constants | Manual; FAQ; ReMoM Generate\_Nodes | AT-WLD-01, 08 – 10 |
| WLD-16 – WLD-19, WLD-26, WLD-32 – WLD-38 | World & encounters: Encounter budgets, Treasure | ReMoM MAPGEN.c, Lair.c; LP 75 | AT-WLD-11 – 13, 18 – 23 |
| WLD-20 – WLD-21, WLD-28 – WLD-29, WLD-39 – WLD-43 | World & encounters: Neutral cities, Raiders and rampaging monsters | ReMoM MAPGEN.c, AIDATA.c; LP 75 | AT-WLD-14, 24, 25 |
| WLD-22, WLD-23, WLD-27, WLD-31 | World & encounters: World constants | ReMoM MAPGEN.c | AT-SET-05, AT-WLD-15, 16 |
| TRN-01 – TRN-03 | Main §4.1 | Manual; ReMoM NEXTTURN.c | AT-TRN-01 – 03 |
| ECO-01 – ECO-06 | Buildings & formulas: Taxes and unrest, Formulas | Manual; FAQ; Apolyton; ReMoM CITYCALC.c | AT-ECO-01 – 06 |
| ECO-07 – ECO-12 | Buildings & formulas: Formulas | Fandom (Casting skill, Mana Focusing); ReMoM NEXTTURN.c | AT-ECO-07 – 12 |
| ECO-13 – ECO-14 | Buildings & formulas: Formulas | Manual; Fandom: Fame; ReMoM Combat.c | AT-ECO-13, AT-CMB-20 |
| ECO-15 | Buildings & formulas: Formulas (Unit gold upkeep). Architecture: mom-rules-classic upkeep stats (§5 example 5) and upkeep phase (§7) | ReMoM Unit\_Gold\_Upkeep, Player\_Armies\_Gold\_Upkeep, Patch\_Units\_Upkeep\_And\_Sound, Unit\_Mana\_Upkeep, Player\_Armies\_And\_Enchantments\_Mana\_Upkeep | No AT yet; scenario tests (Architecture §13) |
| ITM-07, UNT-13, UNT-14, HER-08 – HER-11 | Buildings & formulas: Formulas added | ReMoM NEXTTURN.c, HIRE.c, CITYCALC.c | AT-ECO-14, AT-UNT-12, 13, AT-HER-01, 08, 09 |
| CTY-01 – CTY-09 | Buildings & formulas: Formulas, Racial unrest; World & encounters: Outposts | Manual; Apolyton; LP 76; ReMoM CITYCALC.c | AT-CTY-01 – 08 |
| CTY-10 – CTY-16 | Buildings & formulas: Buildings, Building availability by race | SW Buildings; Manual Table G; ReMoM RACETYPE.c (\_race\_type\_table), CITYCALC.c | AT-CTY-09 – 13 |
| CTY-17 – CTY-19 | Units & races: Races | Manual; SW race pages; Fandom race pages | AT-CTY-14 – 16 |
| UNT-01 – UNT-06 | Units & races: City-built units, Summoned creatures, Experience, Unit abilities | Manual Tables I, J, H, K; FAQ corrections; ReMoM Calc\_Unit\_Level | AT-UNT-01 – 06 |
| UNT-07 – UNT-12 | Units & races; UI inventory: main map | Manual; ReMoM MainScr.c | AT-UNT-07 – 11 |
| HER-01 – HER-07 | Heroes & items: Heroes; Units & races: Experience | FAQ §10.11; Manual; ReMoM NewGame.c (\_hero\_premade\_table), HIRE.c | AT-HER-01 – 07 |
| ITM-01 – ITM-06 | Heroes & items: Item types, Spell powers; Buildings & formulas: Item cost | Fandom: Crafting; Manual Tables L, M; ReMoM ItemMake.c | AT-ITM-01 – 06 |
| ITM-05 | UI inventory: Items. Architecture: Item value and paid (§2); quirk classic.item-value-ignores-forge-discount (§6) | ReMoM Move\_Item, Destroy\_Item (ItemScrn.c) | AT-ITM-05; anvil bug: quirk pair (Architecture §13) |
| MAG-01 – MAG-07 | Spell reference: Spell ranks, realm tables | Manual; Spellbook; FAQ; Fandom: Casting Cost | AT-MAG-01 – 07 |
| MAG-08 – MAG-17 | Spell reference; Buildings & formulas: Casting cost, Dispel | Fandom; ReMoM Casting\_Cost | AT-MAG-08 – 15 |
| MAG-18 – MAG-19 | Spell reference: Arcane | Manual; Fandom: Spell of Return | AT-MAG-16, 17 |
| CMB-01 – CMB-11 | Combat details: Battlefield, Turn order, Rolls; Buildings & formulas | Manual; FAQ; ReMoM Combat.c | AT-CMB-01 – 12 |
| CMB-12 – CMB-19 | Combat details: Battlefield, Rewards | Manual; FAQ; ReMoM Combat.c | AT-CMB-13 – 18 |
| CMB-20 – CMB-29 | Combat details: all tables | ReMoM Combat.c, Combat.h; LP 78 | AT-CMB-01, 07, 09, 10, 12, 18 – 20 |
| CMB-30 | Combat details: Turn order (Strategic Combat Only). Architecture: resolution paths, rule function combat.strategic and quirk classic.strategic-combat-131 (§6, §10) | ReMoM Strategic\_Combat, Get\_Effective\_Hits, Get\_Effective\_Ranged\_Strength, Get\_Effective\_Melee\_Strength (Combat.c) | AT-CMB-02 (path); formula: scenario tests (Architecture §13) |
| CMB-31 | Architecture: resolution paths, rule function combat.captureEmptyCity with the conquest rule (§10) | ReMoM Combat, Combat\_City\_Capture (Combat.c) | No AT yet; scenario tests (Architecture §13) |
| DIP-01 – DIP-12 | Main §9.2; AI & diplomacy: Diplomacy points | Manual; FAQ §10.9; LP 79 | AT-DIP-01 – 06, 10, 11 |
| DIP-13 – DIP-17 | AI & diplomacy: Diplomacy points | LP 79 | AT-DIP-02, 04, 05, 07 – 09 |
| AI-01 – AI-10 | AI & diplomacy: Personalities, Objectives, Hostility, Difficulty multipliers | LP 77; FAQ §10.8; ReMoM MOM\_DAT.c, INITGAME.c, CITYCALC.c | AT-AI-01 – 06 |
| EVT-01 – EVT-08 | Main §10.1 table; Buildings & formulas: Random events | Manual; ReMoM EVENTS.c | AT-EVT-01 – 07 |
| WIN-01 – WIN-07 | Buildings & formulas: Score | ReMoM SCORE.c; FAQ §10.7 | AT-WIN-01 – 05, AT-MAG-17 |
| UI-01 – UI-12 | UI inventory: Screens, Dialogs, Animations | Manual; ReMoM MainScr.c, AdvsrScr.c, CONQUEST.c; GOG hotkey thread | AT-UI-01 – 09 |
| SYS-01 – SYS-08 | UI inventory: Screens (Load/Save, Settings, Hall of Fame) | ReMoM Settings.c, MOX\_BASE.h, NEXTTURN.c; Manual | AT-SYS-01 – 05 |
| NFR-01 – NFR-08 | Main §12 | Manual; FAQ §10.5 | AT-NFR-01 – 03 |
