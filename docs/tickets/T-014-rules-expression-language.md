# T-014: mom-rules: expression language: grammar, types, load errors
Status: done
Epic: Core foundations
Depends on: T-013
Architecture: §5 Rules engine (`Expr` and `Cond`)
Requirements: NFR-02
Tests: new parser, type-check and fuzz tests (`crates/mom-rules/tests/expr.rs`)

## Goal
A small typed, side-effect-free language for modifier values and conditions in content data. Strings are parsed and checked once, at load.

## Scope
- Parser for strings like `"max(1, ceil(base * 3 / 4))"`, `"spell.realm in ['life','nature']"`, `"self.turnsActive > 4"`.
- Types: integer, rational, bool, text, list; context fields taken from a schema passed in (ADR-0201); whitelisted functions `min`, `max`, `ceil`, `floor`, `abs`, `clamp`.
- Type check and name resolution at load, with errors naming the offending text span.

## Split
Split off to T-014a: evaluation (exact rational arithmetic, runtime values, division by zero, the function semantics). This branch ends with a checked tree that can be printed (`Expr::sexpr`) but not run. The line count was about 1000 with tests, over the ~400 guide, because the grammar, the checker and the fuzz harness had to land together for the acceptance criteria to mean anything.

## Out of scope
- Loops, assignment, state access (never).
- Evaluation: T-014a.

## Acceptance criteria
- [x] Parser tests including precedence, rationals and decimals rejected (`"1.5"` is an error, `"3/2"` is fine). (`tests/expr.rs`: `multiplication_binds_tighter_than_addition`, `comparison_binds_tighter_than_not_and_and_or`, `decimals_are_refused_with_their_span`, `rational_literal_is_written_without_spaces`)
- [x] Unknown field or function gives a load error with the span. (`unknown_field_is_a_load_error_with_its_span`, `unknown_function_is_a_load_error_with_its_span`)
- [x] Fuzz test (proptest) that the parser never panics. (`parser_never_panics_on_arbitrary_text`, `parser_never_panics_on_grammar_shaped_text`)
- [x] CI green: `pnpm check` and `cargo deny check` pass (rebased on T-013a; WASM 356433 bytes gzip against the 360000 budget)

## Notes
- The grammar is documented in `crates/mom-rules/CLAUDE.md`.
- `3/2` with no spaces is one rational literal. `x / 3/4` is refused (`DivisionByRationalLiteral`): write `x / 3 / 4` or `x / (3/4)`.
