# ADR-0340: Aggregate stats: signature, base and modifier source

Status: proposed (provisional, written by T-016a)

## Context

Architecture §5 says "every number is a query" and gives unit upkeep as the empire-total case, but not how an aggregate is declared, where its start value comes from, or who supplies its modifiers. T-016a asks for `Rules::aggregate(id, entities, ...)`, sums a per-entity stat over a scope, then applies the aggregate's own modifiers. The ticket leaves three points open: which stat ID is evaluated per entity, what the start value is, and where the aggregate's modifiers come from. The core knows scope membership, so the caller passes the entities.

## Decision

1. **Two stat IDs.** The aggregate has its own `StatDef` (its base, rounding and clamp). The per-entity stat it sums is a second ID. The signature is `Rules::aggregate(agg, of, entities, ctx)`. Adding the per-entity ID to `StatDef` would change every existing stat literal, so it is passed per call.
2. **Each entity goes through the stat path.** Each entity's value is `Rules::stat(of, entity)`, so that stat's own base, modifiers, rounding and clamp apply before the sum.
3. **Start value.** The total starts at the aggregate's base plus the sum of the entities' values. The base is the aggregate's own start (often 0). This makes an empty scope equal to the base with the aggregate's modifiers applied, as T-016a requires.
4. **Modifiers.** The aggregate's modifiers come from the `StatCtx` of the aggregate's subject, which the caller builds with `EffectIndex::modifiers(agg, subject, values)`. This is the same path as `Rules::stat` (ADR-0301). The modifiers then run in the usual phase order on the total, followed by the aggregate's rounding and clamp.
5. **No explain yet.** `aggregate` takes no trace. Explaining an aggregate (per-entity parts in `Explanation::parts`) is left to the upkeep ticket (T-066), which needs it.

## Consequences

- Entity order does not change the result, because the sum is exact integer addition in `Fx`.
- The aggregate's rounding is applied once, to the total, not per entity.
- If the owner prefers the per-entity ID inside `StatDef`, this is a mechanical change to `StatDef` and its literals; no stored IDs are affected.
