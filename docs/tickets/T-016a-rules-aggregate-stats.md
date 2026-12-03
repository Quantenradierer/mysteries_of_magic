# T-016a: mom-rules: aggregate stats (sum over a scope, then phases)
Status: done
Epic: Core foundations
Depends on: T-016
Architecture: §5 Rules engine ("Stats: every number is a query", worked example 5)
Requirements: NFR-02, UNT-06
Tests: new unit tests (`crates/mom-rules/tests/aggregate.rs`); decisions in ADR-0340 (provisional)

## Goal
Split off T-016. Sum a per-entity stat over a scope, then run the aggregate's own modifier phases on the total. This is what empire totals such as unit upkeep need.

## Scope
- `Rules::aggregate(id, entities, ...)`: evaluates `id` for each entity in a scope (through the existing `stat` path), sums the results, then applies the aggregate's own modifiers from the index (`EffectIndex::modifiers` for the aggregate's subject) in phase order.
- Aggregate stats are stats with their own `StatDef`; the per-entity list comes from the caller (the core knows the scope membership).

## Out of scope
- The upkeep numbers themselves (T-066).
- Hooks and triggers (T-017); memo caching (T-116).

## Acceptance criteria
- [x] Aggregate test: per-unit upkeep summed, then a `pct` on the total, then `floor 0`.
- [x] Aggregate of an empty scope equals the aggregate's own base with its modifiers applied (test).
- [x] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
ADR-0301 says `when` conditions take the caller's context; the aggregate subject's context is passed the same way.
