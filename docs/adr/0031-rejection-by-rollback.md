# ADR-0031: A rejected command rolls back its recorded writes

Status: proposed (provisional, written by T-006)

## Context

Architecture §2 says rule code writes only through `Tx`, and §3 says a rejected command changes nothing. Two designs meet that rule: validate everything before the first write, or let writes happen and undo them with the patch inverse when a later check fails. Rhai hooks (EndTurn) can fail after the command has read state, and later rules (T-008 onward) will check after writing.

## Decision

1. `GameState::apply_patch` opens a `Tx`, runs the rule, and on `Err` calls `Tx::rollback`, which applies the inverse of the ops written so far.
2. On `Ok` the `Tx` commits its patch; the state hash is taken after commit.
3. Rules may still validate first (the toy rules do); rollback is the safety net, not an excuse to skip checks.
4. Rollback is tested with writes before a rejection (`tx::tests::rollback_undoes_writes_made_before_a_rejection`).

Provisional: the owner may prefer validate-only rules with no rollback. Rollback is the most reversible choice: removing it later only means deleting one call.

## Consequences

- The write cost of a rejected command is paid twice (write, then undo). Commands are small, so this is acceptable for now; AI search over many hypothetical moves (architecture §2) may want validate-first on hot paths.
- Every write must have an inverse, which the four `PatchOp` kinds provide by construction.
