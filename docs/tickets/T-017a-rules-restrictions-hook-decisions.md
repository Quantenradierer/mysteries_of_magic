# T-017a: mom-rules: restrictions and hook-opened decisions
Status: done
Epic: Core foundations
Depends on: T-017, T-009
Architecture: §5 Rules engine ("Hooks", `Restrict`), §3 ("Decisions inside a command")
Requirements: NFR-02
Tests: new unit tests (`crates/mom-rules/tests/restrict.rs`, `crates/mom-rules/tests/hooks.rs`, `crates/mom-core/src/hook_tests.rs`)

## Goal
Split off T-017. Content can forbid a command with a reason key, and a hook can open a decision that pauses its rule.

## Scope
- `Effect::Restrict { key, command, when, reason }` replaces the placeholder. `EffectIndex::restriction(command, values)` returns the reason key of the first live restriction whose `when` holds, or `None`. It only reads; the caller rejects the command before any write.
- `Action::OpenDecision { kind, options, default }` runs through the sink. It needs the seat from the holder and calls mom-core's `decision::open` (T-009). `ActionSink` gets the matching method.

## Out of scope
- Script triggers and rule-function `Replace`/`Around` (T-120).

## Acceptance criteria
- [x] `Restrict` returns the reason key for a matching command and `None` for another command or a false condition (`tests/restrict.rs`).
- [x] A rejected command leaves the hash unchanged: the restriction is checked before the command's writes are kept, and mom-core's rejection rollback (ADR-0031) undoes any writes made before it (`a_restricted_command_leaves_the_hash_unchanged`). The wording "changes the hash" was a typo for "leaves the hash unchanged", as `mom-core/CLAUDE.md` states.
- [x] A hook that opens a decision pauses its rule until `Decide` resumes it (`a_hook_that_opens_a_decision_pauses_its_rule_until_decide`). Only the decision's continuation resumes; see ADR-0351.
- [x] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
The index has no state, so restrictions are wired into the command handlers' `validate` only when the caller holds the index (T-023 or later).

Built: `Effect::Restrict` (the placeholder was already gone after the T-017 split), `EffectIndex::restriction`, `Action::OpenDecision` with `ActionSink::open_decision`. Decisions and restrictions are provisional in ADR-0351: the rule pauses and its remaining actions are dropped, not resumed.
