# ADR-0351: Restriction matching, hook decision pauses and the sink's seat

Status: proposed (provisional, written by T-017a)

## Context

Architecture §5 lists `Restrict` among the effect kinds and §3 says a rule that needs an answer opens a decision. Neither says how a restriction names the command it forbids, which restriction wins when several match, what happens to the rest of a rule after it opens a decision, or which seat a hook's decision belongs to. ADR-0330 left the action list to T-017 and T-017a; ADR-0130 fixed continuations as a static table.

## Decision

1. **Commands are named by string.** `Effect::Restrict { command }` is the command's kind name as `mom-core` spells it (for example `"move"`). `mom-rules` cannot see `mom-core`'s `Command`, so the caller passes the same name to `EffectIndex::restriction`. Renaming a command kind is a stored-ID change and needs a migration.
2. **Restrictions are not scoped.** A restriction forbids its command whoever holds it. The holder only identifies the slot. There is no `Scope` field.
3. **First restriction.** `restriction` returns the reason of the first live restriction on the command in the order: source rank, content ID, entity, holder, slot. It is the trigger order without priority, so the answer does not depend on insertion order.
4. **Decision pauses the rule.** `Action::OpenDecision` calls `ActionSink::open_decision` and then stops the actions of its own trigger, including the rest of an enclosing `chance` branch. Other triggers on the same hook still run. Remaining actions are not stored; they do not resume on `Decide`. `Decide` resumes only the decision kind's static continuation (ADR-0130). A rule that needs more than its continuation needs a follow-up ticket with stored continuations.
5. **The sink picks the seat and the deadline.** `mom-rules` passes the holder. The sink maps a wizard or a unit's owner to the wizard's seat and refuses `Holder::World`. The sink also chooses the deadline; the test sink uses `0` for none. No production sink exists yet (T-023 or later).

## Consequences

- A rule that opens a decision and has later actions loses those actions unless its continuation repeats them. Content should put the decision last until the follow-up exists.
- Restriction order is fixed by the same keys as triggers, so changing either changes both.
- `mom-core` does not consult the index in any handler yet. Restrictions take effect when T-023 wires the index into `validate`.
