# T-014a: mom-rules: expression evaluation
Status: done
Epic: Core foundations
Depends on: T-014
Architecture: §5 Rules engine ("Stats: every number is a query", `Expr` and `Cond`)
Requirements: NFR-02
Tests: new evaluator tests (`crates/mom-rules/tests/eval.rs`)

## Goal
Run a checked expression (T-014) against a context value, with exact integer and rational arithmetic and no float maths.

## Scope
- Runtime values: integer, exact rational (reduced `i128` numerator and denominator), bool, text; no `Fx` rounding inside an expression (ADR-0200).
- Evaluation of every `Node` kind except list literals and `in`, which T-014b delivers.
- The whitelisted functions `min`, `max`, `ceil`, `floor`, `abs`, `clamp`.
- Checked arithmetic: overflow and division by zero are evaluation errors, never panics.
- A `Cond` evaluates to bool (`Expr::eval_cond`). Conversion of a rational result to `Fx` happens only at the stat boundary, with the named rounding of the stat (not in this ticket).

## Split
Split off to T-014b: list values and `in` membership (`Value::List`, list literals and list fields, membership against a literal or a context list). Until T-014b lands, checked trees that contain a list or `in` return `EvalErrorKind::Unsupported`. The branch was about 570 lines with tests, over the ~400 guide. The functions stay here because the headline criterion `max(1, ceil(base * 3 / 4))` needs them.

## Out of scope
- Loops, assignment, state access (never).
- Providers and schema catalogues (T-016).
- List values and `in` (T-014b).

## Acceptance criteria
- [x] `max(1, ceil(base * 3 / 4))` evaluates exactly for base 1..10 (table test).
- [x] Division by zero and overflow return an error and never panic (test with a zero divisor and `i64::MAX` operands; property test over extreme operands).
- [x] Scalar evaluation allocates nothing (checked by code review: `Value` is `Copy`, no heap in any scalar path).
- [x] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
Starts from `crates/mom-rules/src/expr/mod.rs` (`Node`, `BinOp`, `Func`) and the checker in `parse.rs`. Evaluation lives in `crates/mom-rules/src/expr/eval.rs`.
