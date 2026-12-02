# T-009: mom-core: decisions with deadlines (prompts that pause a rule)
Status: done
Epic: Core foundations
Depends on: T-008, T-008a
Architecture: §3 Commands and events ("Decisions inside a command")
Requirements: —
Tests: new unit tests (`mom-core` decision module)

## Goal
The first of the three command-layer mechanisms later rules rely on: prompts that pause resolution until a seat answers.

## Scope
- `Decision { seat, kind, options, default, deadline }` row in the state's decisions table, created through `Tx::create_decision` (ID from `meta.next_id`).
- `decision::open` (a rule opens a prompt and gets `decision.required`) and `decision::check_opening`.
- `Decide { decision, option }` command: only the decision's seat may answer; it removes the row and resumes the rule through the continuation registered for the decision's kind; emits `decision.resolved`.
- `decision::answer_default` for timeouts and AI takeover: a `Decide` from the decision's own seat with its default option.
- Rejects: `UnknownDecision`, `NotYourDecision`, `InvalidOption`, `UnknownDecisionKind`, `UnknownSeat`.
- Decisions and the deadline rule are recorded in ADR-0130 (proposed).

## Split off
- **T-009a** (Debug command family, `meta.debug`, NFR-08): moved out of this ticket.
- **T-009b** (option registry and `SetOption`, NFR-07): moved out of this ticket.

The ticket as first written covered all three mechanisms (about 800 changed lines). Decisions alone come to about 470 changed lines, including tests, which is just over the ~400 guide. They are the part later tickets need first (T-017, T-022, T-072).

## Out of scope
- Quirk rows that reproduce 1.31 bugs (blocked by ADR-0004; see README epic notes).
- Debug commands and the `SetOption` command (T-009a, T-009b).

## Acceptance criteria
- [x] A test rule that opens a decision pauses, resumes on `Decide`, and resumes with the default via `answer_default`.
- [ ] Moved to T-009a: debug commands rejected in a non-debug game and accepted in a debug game.
- [ ] Moved to T-009b: changing an option through `SetOption` is logged and changes a test stat; options appear in the lock hash.
- [x] Golden hashes unchanged (no state table or row layout the golden log touches changed; the decisions table is empty there).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
- Dependents on decisions (T-017, T-022, T-072) stay on T-009, which delivers them.
- T-106 (debug shortcuts) depends on T-009a; T-115 (settings) depends on T-009b.
