# T-013: mom-rules: stat registry, modifier phases, total order, aggregation, rounding
Status: ready
Epic: Core foundations
Depends on: T-008
Architecture: §5 Rules engine ("Stats: every number is a query", "Collecting and ordering modifiers")
Requirements: NFR-02
Tests: new stat unit tests

## Goal
Every number is a stat evaluated from a base plus ordered modifiers; no rule reads a stored derived value.

## Scope
- New crate `crates/mom-rules` (`no_std`, `CLAUDE.md`).
- `StatDef { id, ctx, base, round, clamp }`, `StatCtx`, `Rules::stat(id, ctx) -> Fx`.
- Phases `base, level, flat, pct, mult, cap, set, round`; `Op { Add, Pct, Mul, Cap, Floor, Set }`; total order phase → priority → source rank → content ID → entity ID.
- `pct` modifiers summed per `group` and applied once; groups with `aggregate: max`.
- Modifiers supplied as a plain list for now (providers come in T-016).

## Out of scope
- Expressions (T-014), explain (T-015), providers (T-016).

## Acceptance criteria
- [ ] Tests for each phase and op, for pct grouping, for max-aggregation, for clamp and rounding.
- [ ] Shuffling the input modifier list never changes a result (test over permutations).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Integers and `Fx` only.
