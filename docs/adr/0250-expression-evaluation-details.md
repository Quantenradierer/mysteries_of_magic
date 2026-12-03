# ADR-0250: Expression evaluation details the docs leave open

Status: proposed (provisional, written by T-014a)

## Context

ADR-0200 fixes exact arithmetic and checked errors, but not how mixed numeric types promote, how comparisons overflow, or how an empty clamp range behaves. T-014a needed answers to implement them.

## Decision

1. **Mixed numeric results promote.** `min`, `max`, `abs` and `clamp` keep `Int` when every argument is an integer. If any argument is a rational, the result is a rational, even when the chosen value is an integer (`min(base, 3/2)` gives `1/1`).
2. **Comparisons are exact and can overflow.** Comparing two rationals cross-multiplies; an intermediate overflow is `EvalErrorKind::Overflow`, not a wrong answer.
3. **`clamp(x, lo, hi)` with `lo > hi` is an evaluation error** (`EmptyClamp`), not a silent pick.
4. **Rationals are reduced on construction.** `Rat::new` returns `None` when the reduced value does not fit `i128`, and the evaluator reports that as `Overflow`. No cross-reduction before multiplying, so some results that would fit can overflow early; that is safe and stays a checked error.
5. **`and` and `or` short-circuit.** The right side is not evaluated when the left side decides, so `flag and base / 0 > 1` is false rather than a division error.

## Consequences

- Rules that mix integer and rational operands return rationals; the stat boundary converts them with the stat's rounding (ADR-0100).
- Owner may prefer a different promotion rule for item 1; only the `promote` helper in `crates/mom-rules/src/expr/eval.rs` changes.
