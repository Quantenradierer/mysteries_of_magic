# Later planned

Everything here is planned for after the classic game and is out of scope for the v1.31 requirements in the main tab. The base product is **Classic 1.31**, rules exactly as specified; every item below ships as an optional **mod** (ruleset, content pack or feature module) on top of it, so classic play stays untouched.

## Principles

- **LP-01** Classic 1.31 shall be the default ruleset and shall stay playable unchanged when no mods are enabled.
- **LP-02** Every feature below shall be delivered as a mod that can be switched on per game; a saved game records its ruleset and mods with versions.
- **LP-03** The game shall run in the browser (TypeScript), on desktop and touch devices.

## Better UI

- **LP-04** A modern, resolution-independent UI shall replace the 320 × 200 screens; an optional "classic look" skin keeps the original art.
- **LP-05** Tooltips shall show the maths behind every number (e.g. why a city has 3 rebels, how a hit chance was reached).
- **LP-06** An empire overview shall list every city's growth, unrest, income and production on one screen.
- **LP-07** Alerts shall be clickable ("go to"), and the turn summary shall link to each event.
- **LP-08** Accessibility: scalable text, rebindable keys, colourblind-safe banner colours, touch controls.

## Multiplayer

- **LP-09** Hotseat, live online and asynchronous (play-by-cloud) games shall be supported. Hotseat and live online moved to version 1 (NFR-01); asynchronous play stays here.
- **LP-10** Simultaneous turns: all players shall be able to move at the same time, with a turn timer and a "ready" button; sequential turns remain an option. Moved to version 1 (NFR-01).
- **LP-11** Battles during simultaneous turns shall follow a chosen rule: pause only the two players involved, quick-combat by the defender's choice, or resolve battles between turns. Moved to version 1 (NFR-01).
- **LP-12** A dropped player shall be taken over by the AI and may reconnect mid-game. Moved to version 1 (NFR-01).
- **LP-13** Teams and shared victory, shared vision with allies, and transfer of cities and units between allies.
- **LP-14** Spectators, replay files and a "what happened while you moved" summary.
- **LP-15** Games of up to 14 wizards (all premade wizards), human or AI. Moved to version 1 (NFR-01).

## Quality of life

- **LP-16** Build queues and saved city templates.
- **LP-17** Rally points for new units, auto-explore, auto-roads, grouped stacks and unit queues.
- **LP-18** Favourite spells, re-cast last spell and casting queues.
- **LP-19** Undo for moves that did not reveal anything new or start a combat.
- **LP-20** Cloud saves and play across devices.

## Larger worlds

- **LP-21** Map sizes beyond 60 × 40 and more than two planes (a third plane, or temporary planes opened by spells or events). Map size moved to version 1 (NFR-01); extra planes stay here.
- **LP-22** Seasons or weather that change movement, food and spells.

## New content

- **LP-23** New units, buildings, races, spells, heroes, items, retorts and creatures, added as content packs.
- **LP-24** More victory conditions (hold nodes, alliance victory, score limit).
- **LP-25** Quests and events (clear a lair, protect a city); lairs that regrow over time.
- **LP-26** Deeper diplomacy: trade routes, tribute deals, city trades.
- **LP-27** Hero skill choices on level-up, item sets and hero-only dungeons.

## Tactical combat

- **LP-28** Larger battlefields, terrain height and cover, flanking and facing.
- **LP-29** Hit odds shown before an attack; combat replays.
- **LP-30** Siege equipment and better naval battles.

## Longevity

- **LP-31** Map and scenario editor; a campaign or story mode.
- **LP-32** Mod browser and workshop for sharing rulesets and content packs.
- **LP-33** Shareable seeds, daily and weekly challenge maps and leaderboards.
- **LP-34** Tutorial and in-game advisor for new players.

The architecture that makes these mods possible is described in the separate architecture document.
