# ADR-0004: Base content is original

Status: proposed (2026-12-02), awaiting the owner

## Context

The spec describes a faithful remake of Master of Magic 1.31, and the architecture ships "Classic 1.31" as a data mod transcribed from the spec's reference tabs. Those tabs reproduce the original's named content: 214 spells, 35 named heroes, 14 races with their units, wizard portraits and names, the screen inventory, and a classic-look skin built from the original's assets. The product name was already changed to "Mysteries of Magic" (architecture §15, Licensing), but renaming does not change what that content is. The AI agents building this project will not author a recreation of a specific existing game's named content, characters or look.

The engine design itself (deterministic core, rules engine, mods, multiplayer, AI) is not tied to that content, and game mechanics in the genre are not the problem.

## Decision

- The base game ships an original content pack: original races, units, spells, heroes, items and names, designed for the same kinds of mechanics (realms, retorts, city growth, tactical combat), with its own balance.
- No classic-look skin and no importer for original game assets in the official repository.
- The spec's reference tabs stay as research material on how the genre's systems work. Values and names are not copied into data files.
- Requirements and acceptance tests that name original content are rewritten against the original pack when the relevant feature is built. Tests of mechanics (for example, a 30% hit rate) keep their numbers.

## Consequences

- "Classic 1.31 parity", the quirk registry for 1.31 bugs and the parity gate (architecture §6, §16) are dropped or reframed as "the base ruleset".
- Engine work (`docs/tickets/`, everything not marked blocked on this ADR) is unaffected and can start now with neutral test content.
- The owner and an agent design the original content pack as its own workstream.
