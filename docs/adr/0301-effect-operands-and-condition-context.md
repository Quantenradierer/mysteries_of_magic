# ADR-0301: Effect operands are fixed values; conditions read the caller's context

Status: proposed (provisional, written by T-016)

## Context

An effect has a `value` that architecture §5 writes as an expression (`"3/2"`, `"-50"`) and a `when` condition written in the expression language. Conditions need a context: ADR-0201 says the checker takes a schema and evaluation takes values in that schema's order. The index runs for many stats and subjects, so it cannot know a context's layout itself. Expression-valued operands also need the boundary from exact rationals to `Fx`, which ADR-0200 puts at the stat boundary.

## Decision

1. **Operands are `Fx` constants** in `Effect::Modifier`. Expression-valued operands (`"3/2"`, `"max(1, ...)"`) are deferred. They need the rational-to-`Fx` conversion at the stat boundary with the stat's rounding, which belongs with aggregates (T-016a) or with content loading (T-019).
2. **Conditions are compiled `Expr`s.** `EffectIndex::modifiers` and `has_tag` take `values: &[Value]` in the layout of the schema the caller compiled against. The index does not know schemas. A missing field or a type error is `ProviderError::Eval`, never a silent false.
3. **`None` `when` is always true.**
4. **Placeholders.** `Trigger` and `Restrict` are stored with their key and never live until T-017 gives them behaviour.
5. **Effect keys** are `ContentId`s. Turning content strings into IDs is the loader's job (T-019).

## Consequences

- Content with expression-valued effect operands does not load until T-016a or T-019 adds the conversion. Only fixed values are supported now.
- The caller builds a context slice per subject; a later memo cache (T-116) may keep one.
- If the owner prefers the index to hold a schema, only `condition` in `index.rs` changes.
