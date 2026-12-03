# T-017a: mom-rules: restrictions and hook-opened decisions
Status: ready
Epic: Core foundations
Depends on: T-017, T-009
Architecture: §5 Rules engine ("Hooks", `Restrict`), §3 ("Decisions inside a command")
Requirements: NFR-02
Tests: new unit tests

## Goal
Split off T-017. Content can forbid a command with a reason key, and a hook can open a decision that pauses its rule.

## Scope
- `Effect::Restrict { key, command, when, reason }` replaces the placeholder. `EffectIndex::restriction(command, values)` returns the reason key of the first live restriction whose `when` holds, or `None`. It only reads; the caller rejects the command before any write.
- `Action::OpenDecision { kind, options, default }` runs through the sink. It needs the seat from the holder and calls mom-core's `decision::open` (T-009). `ActionSink` gets the matching method.

## Out of scope
- Script triggers and rule-function `Replace`/`Around` (T-120).

## Acceptance criteria
- [ ] `Restrict` returns the reason key for a matching command and `None` for another command or a false condition.
- [ ] A rejected command changes the hash: the restriction is checked in validation, and mom-core's rejection rollback (ADR-0031) applies (test in `mom-core`).
- [ ] A hook that opens a decision pauses its rule until `Decide` resumes it (test in `mom-core`).
- [ ] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
The index has no state, so restrictions are wired into the command handlers' `validate` only when the caller holds the index (T-023 or later).
