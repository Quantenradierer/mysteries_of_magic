# T-014a: mom-rules: expression evaluation
Status: ready
Epic: Core foundations
Depends on: T-014
Architecture: §5 Rules engine ("Stats: every number is a query", `Expr` and `Cond`)
Requirements: NFR-02
Tests: new evaluator tests

## Goal
Run a checked expression (T-014) against a context value, with exact integer and rational arithmetic and no float maths.

## Scope
- Runtime values: integer, exact rational (reduced `i128` numerator and denominator), bool, text, list; no `Fx` rounding inside an expression (ADR-0200).
- Evaluation of every `Node` kind, with the whitelisted functions `min`, `max`, `ceil`, `floor`, `abs`, `clamp`.
- Checked arithmetic: overflow and division by zero are evaluation errors, never panics.
- A `Cond` evaluates to bool. Conversion of a rational result to `Fx` happens only at the stat boundary, with the named rounding of the stat.

## Out of scope
- Loops, assignment, state access (never).
- Providers and schema catalogues (T-016).

## Acceptance criteria
- [ ] `max(1, ceil(base * 3 / 4))` evaluates exactly for base 1..10 (table test).
- [ ] Division by zero and overflow return an error and never panic (test with a zero divisor and `i64::MAX` operands).
- [ ] Evaluation allocates nothing for scalar results (checked by code review; list membership uses no heap).
- [ ] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
Starts from `crates/mom-rules/src/expr/mod.rs` (`Node`, `BinOp`, `Func`) and the checker in `parse.rs`.
