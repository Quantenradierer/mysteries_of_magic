# ADR-0330: Trigger order, action targets and the action sink

Status: proposed (provisional, written by T-017)

## Context

Architecture §5 says triggers on one hook run in the same total order as modifiers, and lists declarative actions. It does not say which fields order a trigger (triggers have no phase), who an action acts on, how amounts that come out of expressions become integers, or how the rules crate reaches state without depending on `mom-core`. `mom-core` only depends on `mom-rules` as a dev-dependency, and the WASM budget is tight (ADR-0005).

## Decision

1. **Trigger order.** Triggers on one hook sort by priority, then source rank, content ID, entity number, holder and slot. A trigger has no phase, so modifier phases do not apply. The last two fields only break ties that the first four leave.
2. **Action target.** Actions act on the holder the trigger is attached to. Actions aimed at the subject (for example Nature's Wrath on the caster) are a follow-up and need a target field.
3. **Scope is required.** `Effect::Trigger` takes a `Scope`; use `World` for a trigger that applies to any subject. Architecture §5 shows it as optional.
4. **Integers only.** An amount or `chance` percentage must evaluate to an integer. A rational is refused with `RaiseError::NotInteger`, never rounded (ADR-0200).
5. **Sink, not state.** `mom-rules` calls `ActionSink::apply` once per resolved action and `ActionSink::roll` once per `chance`, in order. `mom-core` implements the trait over `Tx` later. A sink error stops the run, and the caller rolls the command back.
6. **Named stream.** `chance` names its stream; the sink must draw only from it.
7. **Hook names** are registered once with `Rules::define_hook` and numbered in registration order.

## Consequences

- Trigger order changes only through the four keys above; a change means re-recording golden tests that involve triggers.
- Mods can add hooks at load time. Hook IDs depend on the order names are defined, so the loader must define them in a fixed order (T-019).
- `mom-rules` keeps no I/O and no state, and the WASM core does not link it.
- If the owner wants a phase on triggers, add it as the first key and update item 1.
