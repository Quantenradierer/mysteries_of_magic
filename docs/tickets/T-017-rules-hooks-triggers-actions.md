# T-017: mom-rules: hooks, triggers, declarative actions, restrictions
Status: ready
Epic: Core foundations
Depends on: T-016, T-009
Architecture: §5 Rules engine ("Hooks")
Requirements: NFR-02
Tests: new unit tests

## Goal
Content can react to named moments inside a transaction with declarative actions, and can forbid commands.

## Scope
- Hook registry with string IDs; `raise(hook, ctx, tx)` runs matching triggers in the total order.
- Declarative actions: `adjust` (resource), `damage`, `heal`, `addEnchantment`, `removeEnchantment`, `spawnUnit`, `changeTerrain`, `endCondition`, `emit`, `chance` branch on a named stream.
- `Restrict { command, when, reason }` checked during validation.
- Hooks may open a decision (T-009).

## Out of scope
- Script triggers and rule-function `Replace`/`Around` (T-120).

## Acceptance criteria
- [ ] Trigger order test with several sources on one hook.
- [ ] `Restrict` rejects a matching command with its reason key and leaves the hash unchanged.
- [ ] `chance` draws only from the named stream (test that other streams are untouched).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Hooks are not events: nothing reacts to events.
