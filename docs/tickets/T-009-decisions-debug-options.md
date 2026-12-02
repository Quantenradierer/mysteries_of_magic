# T-009: mom-core: decisions with deadlines, Debug commands, SetOption and the option registry
Status: ready
Epic: Core foundations
Depends on: T-008, T-008a
Architecture: §3 Commands and events ("Decisions inside a command", "Settings that change rules, and debug commands"), §6 Mod system ("Fidelity layer")
Requirements: NFR-07, NFR-08
Tests: new unit tests

## Goal
The three command-layer mechanisms later rules rely on: prompts that pause resolution, test/debug commands, and rule-relevant options that enter the lock.

## Scope
- `Decision { id, seat, kind, options, default, deadline }` table; `decision.required` event; `Decide` command resumes the paused rule via a registered continuation keyed by decision kind; `answer_default` helper for timeouts and AI takeover.
- `Debug` command family (set field, give resource, reveal map, add entity, set RNG stream) refused unless `meta.debug` is set at creation; the flag is part of the lock.
- `SetOption { wizard, option, value }` for per-wizard rule options; option registry (`ruleConstants.options`: id, scope, default, kind `deviation` or `option`) and an `enabledIf` gate evaluated by rules.
- Events for each.

## Out of scope
- Quirk rows that reproduce 1.31 bugs (blocked by ADR-0004; see README epic notes).

## Acceptance criteria
- [ ] A test rule that opens a decision pauses, resumes on `Decide`, and resumes with the default via `answer_default`.
- [ ] Debug commands are rejected in a non-debug game and accepted in a debug game.
- [ ] Changing an option through `SetOption` is logged and changes a test stat; options appear in the lock hash.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
NFR-08's original key combos map to UI shortcuts that send `Debug` commands (T-106).
