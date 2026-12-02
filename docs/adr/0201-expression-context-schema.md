# ADR-0201: Expression context fields come from an explicit schema

Status: proposed (provisional, written by T-014)

## Context

Architecture §5 says a stat declares its context fields with `CtxShape`. `CtxShape` is currently a three-variant enum with no field list, and the field names in the examples (`spell.realm`, `self.turnsActive`) do not match it. The checker must resolve names, and a load error must name the span, so it needs the list of fields and their types.

## Decision

1. **The checker takes the schema as an argument** (`&[Field]` with a path and a `Ty`). `mom-rules` does not hold a global catalogue of fields.
2. **The field catalogue per `CtxShape` is owned by the stat registration** (T-016 and the content schemas, T-019). It is built from Rust statics or from content, and passed to `Expr::compile`.
3. `CtxShape` stays as it is until T-016 needs it to pick a catalogue.
4. Field references are stored as indices into the schema, so evaluation does not do name lookups.

## Consequences

- Tests and content tooling can compile expressions against any schema, which keeps T-014 free of content (neutral test fields only).
- Two stats that share a shape must share a catalogue; T-016 decides how that is written down.
- If the owner prefers the catalogue to live on `CtxShape` directly, only the call site changes; the checker does not.
