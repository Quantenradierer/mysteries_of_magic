# T-017: mom-rules: hooks, triggers, declarative actions
Status: done
Epic: Core foundations
Depends on: T-016, T-009
Architecture: §5 Rules engine ("Hooks")
Requirements: NFR-02
Tests: new unit tests (`crates/mom-rules/tests/hooks.rs`)

## Goal
Content can react to named moments inside a transaction with declarative actions.

## Scope
- Hook registry with string names: `Rules::define_hook`, `Rules::hook`. IDs are `HookId`.
- `Effect::Trigger { key, on, scope, priority, when, actions }` replaces the placeholder. It is stored per hook in `EffectIndex`.
- `EffectIndex::raise(hook, subject, values, sink)` runs the triggers that reach the subject and whose `when` holds, in the total order: priority, source rank, content ID, entity, then holder and slot (ADR-0330).
- Declarative actions (`Action`): `adjust` (resource), `damage`, `heal`, `addEnchantment`, `removeEnchantment`, `spawnUnit`, `changeTerrain`, `endCondition`, `emit`, `chance` branching on a named stream. The rules crate has no state: each applied action goes to the caller's `ActionSink`, which mom-core implements over `Tx` in a later ticket.

## Out of scope
- Script triggers and rule-function `Replace`/`Around` (T-120).
- `Restrict` and hooks that open a decision: split off to T-017a.

## Acceptance criteria
- [x] Trigger order test with several sources on one hook (`triggers_on_one_hook_run_in_total_order`).
- [x] `chance` draws only from the named stream: the test sink holds real `Rng` streams, and the other stream is unchanged (`chance_draws_only_from_its_named_stream`).
- [x] Golden hashes unchanged (no change to `mom-core`; see Notes).
- [x] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
- Hooks are not events: nothing reacts to events.
- Split: the ticket as written was about 720 changed lines including tests, over the ~400 guide. `Restrict` and the decision action moved to T-017a. The branch is still about 640 lines, mostly the test file, because the trigger order, scope, action and chance tests each need their own sink setup.
- `mom-rules` is a dev-dependency of `mom-core` only, so the WASM core does not link it (ADR-0330, ADR-0005 budget).
- Golden hashes: `mom-core` is untouched, so `fixtures/golden-replay.json` does not change.
