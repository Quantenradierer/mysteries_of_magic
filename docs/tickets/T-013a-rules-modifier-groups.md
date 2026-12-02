# T-013a: mom-rules: modifier groups, sum and max aggregation
Status: ready
Epic: Core foundations
Depends on: T-013
Architecture: §5 Rules engine ("Collecting and ordering modifiers", aggregation rules)
Requirements: NFR-02
Tests: new stat unit tests in `crates/mom-rules/tests/`

## Goal
Split off T-013. Modifiers can share a group, and a group decides how its members combine: sum, or take the best value and apply it once.

## Scope
- `GroupId` and `Modifier.group: Option<GroupId>`; `Rules::define_group(id, Aggregate)` with `Aggregate { Sum, Max }`; duplicate groups refused.
- Within one phase, members of a group with the same op merge into one step at the position of the first member (the rule is in ADR-0100).
  - `Add` and `Pct` merge under `Sum` (operands added) and `Max` (largest operand kept).
  - `Mul` merges only under `Max`. Under `Sum` each member applies in order.
  - `Cap`, `Floor` and `Set` never merge.
  - Ungrouped modifiers never merge. Ungrouped `Pct` modifiers each apply on their own.
- Permutation test extended to grouped modifiers.

## Out of scope
- Expressions (T-014), explain (T-015), providers (T-016).

## Acceptance criteria
- [ ] Tests for pct grouping (group sums, applied once) against ungrouped compounding.
- [ ] Tests for max-aggregation on `Add`, `Pct` and `Mul`.
- [ ] Tests that `Sum` on `Add` matches ungrouped adds, and that `Cap`, `Floor` and `Set` ignore groups.
- [ ] Shuffling the input modifier list still never changes a result, with grouped modifiers included.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Integers and `Fx` only. Starts from the stat evaluation in `crates/mom-rules/src/lib.rs` (T-013).
