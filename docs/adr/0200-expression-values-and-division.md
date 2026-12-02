# ADR-0200: Expression values are exact rationals; division never rounds

Status: proposed (provisional, written by T-014)

## Context

Architecture §5 says expressions are typed, and the ticket names a rational type backed by `Fx`. `Fx` is milli-units, so `base * 3 / 4` cannot always be stored exactly in `Fx`. Turning a division into `Fx` needs a rounding mode, and ADR-0100 forbids implicit rounding. The expression language also needs a literal form for rationals (`3/2`) that does not clash with division.

## Decision

1. **Expression arithmetic is exact.** Integers and rationals are kept as reduced fractions (`i128` numerator and denominator, checked). Nothing inside an expression rounds.
2. **`/` always yields a rational**, even for two integers. `ceil`, `floor` are the only ways to get an integer out of a rational, and each names its rounding in the function name.
3. **Conversion to `Fx` happens only at the stat boundary**, using the stat's own `round` (ADR-0100). Expressions never produce `Fx` directly.
4. **Rational literals** are `N/D` with no spaces (`3/2`), reduced at parse time. A `/` with spaces is always division. A rational literal on the right of `/` is refused (`x / 3/4`), because `x/3/4` is easy to misread; the author writes `x / 3 / 4` or `x / (3/4)`.
5. Decimals are refused at load (`1.5`), as content never carries floats.

## Consequences

- Evaluation (T-014a) must check overflow and division by zero on `i128`; both are evaluation errors, never panics.
- A rule written with `/` may give a different result from one written with `Fx` multiply by a rounded constant. That is intended: rounding happens once, at the stat.
- Changing these rules later changes rule results, so golden tests must move with them.
