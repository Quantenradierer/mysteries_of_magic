# ADR-0130: Decisions: continuations, seat answers and deadlines (provisional, written by T-009)

Status: proposed (provisional, written by T-009)

## Context

Architecture §3 says a rule that needs an answer opens a `Decision` record, emits `decision.required`, pauses, and resumes when a `decide` command arrives. It does not say how a paused rule is resumed, who may answer, what a deadline does, or who sees the prompt. Those choices shape every rule that prompts (raze, hero and mercenary offers, treaties, lair confirmation), so `mom-core` needs one before T-017 and T-022 build on it.

## Decision

1. **Continuations live in a static table keyed by decision kind** (`decision::CONTINUATIONS`). `Decide` looks up the kind and calls the function, which writes through `Tx`. Adding a kind means adding a row. A loader-supplied registry (from mod content) is deferred to T-017 and T-018, where rules first arrive as data.
2. **The pause is the absence of the effect.** The rule's handler writes only the `Decision` row and returns. Its effect runs only inside the continuation, so a paused rule has no partial writes.
3. **Only the decision's seat may answer.** `Decide` from another seat is refused with `NotYourDecision`. The seat is the one the envelope carries (set by the host).
4. **The default answer goes through the same command.** `decision::answer_default` builds a `Decide` from the decision's own seat with its default option and applies it. A timeout, AI takeover or hotseat "auto" all use this one path.
5. **The core stores the deadline and never reads the clock.** A `deadline` turn is a field of the row. The host (T-022) decides when to call `answer_default`. Time enters the core only as commands, as §3 requires.
6. **Visibility of `decision.required` is `All`.** The event carries only the decision ID, seat and kind. The options and default are in state and are not in the event, so the event reveals no more than the kind. A later ticket can narrow this to `Owner` once prompts carry hidden information.
7. **Decision IDs come from `meta.next_id`** like every other runtime ID, and are never reused.

Everything here is the most reversible choice. The owner can change it before T-017 relies on it.

## Consequences

- A kind with no continuation cannot be opened (`UnknownDecisionKind`), so a rule cannot pause on a prompt it cannot resume.
- `Command::Decide` and the three decision events are boundary types; `pnpm types` regenerates them.
- The `Decision` row gained its fields with an empty table in the golden log, so no golden hash moved.
- The probe kind `test:probe` is registered like any kind, so the tests can drive it. No shipped rule uses it.
