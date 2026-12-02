# ADR-0140: Debug operation shapes and who may send them (provisional, written by T-009a)

Status: proposed (provisional, written by T-009a)

## Context

Architecture §3 says debug codes (NFR-08) and the test console are `Debug` commands, refused unless the game was created with debug enabled. It does not say which operations exist, how their arguments cross the boundary, which seat may send them, or what they emit. T-106 (debug shortcuts) and the acceptance test console need those answers now.

## Decision

1. **One typed op per need, not a generic field setter.** `DebugOp` has five ops: `SetWizardGold`, `GiveGold`, `AddUnit`, `SetRngStream`, `OpenTestDecision`. Each is a named write through `Tx`. A generic "set any field" op would bypass the field checks each rule relies on, so new ops arrive with the ticket that needs them.
2. **Any seat may send a debug op in a debug game.** The only gate is `Meta.debug`, set at creation. No seat or wizard ownership check is made. The owner can narrow this (for example to the sender's own wizard) before multiplayer debug games ship; that is a validation change, not a format change.
3. **Gold crosses as a decimal string** (`i64`, like u64 under ADR-0006). JavaScript numbers lose precision past 2^53. Gold changes are checked with `checked_add`; an overflow is `Reject::Overflow`.
4. **`debug.applied` is public (`Visibility::All`)** and carries the op name. A debug game is already flagged in the lock, so hiding the use gains nothing.
5. **`OpenTestDecision` uses the probe kind** (`test:probe`, options `a`/`b`, default `b`) and a deadline of the next turn. It exists so the acceptance console can exercise `decision::open` and `Decide` without a shipped rule.
6. **`Meta.debug` is the last field of `Meta`.** Tracked field numbers follow declaration order, so appending keeps existing patch field keys valid.

Everything here is the most reversible choice. The owner can change it before T-106 relies on it.

## Consequences

- `Command::Debug`, `EventKind::DebugApplied` and three `Reject` variants are boundary types; `pnpm types` regenerates them.
- Every golden hash moved, because the canonical bytes of `Meta` gained a bool. The replayed commands and the runaway rejection are unchanged. The fixture was re-recorded in the T-009a commit.
- Reveal map, mana/skill and AI personality reroll stay out of scope (T-011, T-071, T-097).
