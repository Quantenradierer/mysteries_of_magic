# T-014: mom-rules: expression and condition language
Status: ready
Epic: Core foundations
Depends on: T-013
Architecture: §5 Rules engine (`Expr` and `Cond`)
Requirements: NFR-02
Tests: new parser and evaluator tests

## Goal
A small typed, side-effect-free language for modifier values and conditions in content data.

## Scope
- Parser for strings like `"max(1, ceil(base * 3 / 4))"`, `"spell.realm in ['life','nature']"`, `"self.turnsActive > 4"`.
- Types: integer, rational (`Fx`), bool, string, list; context field paths declared by the stat's `CtxShape`; whitelisted pure functions (`min`, `max`, `ceil`, `floor`, `abs`, `clamp`).
- Type check at load with errors naming the offending text span; compile to an AST evaluated without allocation where possible.

## Out of scope
- Loops, assignment, state access (never).

## Acceptance criteria
- [ ] Parser tests including precedence, rationals and decimals rejected (`"1.5"` is an error, `"3/2"` is fine).
- [ ] Unknown field or function gives a load error with the span.
- [ ] Fuzz test (proptest) that the parser never panics.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Keep the grammar documented in `crates/mom-rules/CLAUDE.md`.
