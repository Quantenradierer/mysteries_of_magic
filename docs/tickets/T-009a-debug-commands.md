# T-009a: mom-core: Debug command family behind the debug flag
Status: done
Epic: Core foundations
Depends on: T-009
Architecture: §3 Commands and events ("Settings that change rules, and debug commands")
Requirements: NFR-08
Tests: new unit tests

## Goal
Test and debug operations that normal games refuse, so the debug shortcuts (T-106) and the acceptance test console have commands to send.

## Scope
- `Meta.debug` set at game creation (a constructor flag). It is part of the state, so it is hashed and saved; the ruleset lock (T-025) records it.
- `Command::Debug { op }` refused with `DebugDisabled` unless `Meta.debug` is set.
- Ops: set field (a wizard's gold), give resource (gold, checked for overflow), add entity (a unit), set RNG stream (one stream's state from a seed), open a test decision (through T-009's `decision::open`).
- Each op emits `debug.applied` and writes only through `Tx`, so its patch undoes it exactly.
- The `meta.debug` bool changes the canonical bytes, so every golden hash moves: re-record `fixtures/golden-replay.json` on this branch with that reason in the commit message.

## Out of scope
- Reveal map (Alt+RVL): needs the fog and vision layers, see T-011.
- Give mana and skill (Alt+PWR): needs the magic fields, see T-071.
- Reroll AI personalities (Alt+P): see the AI tickets (T-097).

## Acceptance criteria
- [x] Debug commands are rejected in a non-debug game and accepted in a debug game.
- [x] Every debug op's patch undoes exactly (inverse restores the hash).
- [x] Golden hashes re-recorded on purpose, with the reason in the commit message.
- [x] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
- Split from T-009 (the original ticket covered decisions, debug and options together).
- Shapes, seat rule and gold encoding: ADR-0140 (proposed, provisional).
