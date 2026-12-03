# T-014b: mom-rules: expression list values and membership
Status: ready
Epic: Core foundations
Depends on: T-014a
Architecture: §5 Rules engine ("Content as data": `"spell.realm in ['life','nature']"`)
Requirements: NFR-02
Tests: new evaluator tests (`crates/mom-rules/tests/eval.rs`)

## Goal
Evaluate list literals and `in`, so that a condition such as `spell.realm in ['life', 'nature']` runs against a context.

## Scope
- `Value::List`, as a reference-counted list so that cloning never copies elements. The variant must keep `Value` covariant in its lifetime: `Cow<'a, [Value<'a>]>` breaks that, so do not use it.
- List literal evaluation, and list-valued context fields.
- `in` for numeric and text membership, against a literal list or a context list, exact for rationals (`base / 2 in [3/2, 5/2]`). Membership walks the list in place: a literal or context list needs no heap allocation to test membership.
- Remove the `EvalErrorKind::Unsupported` arms for `Node::List` and `BinOp::In`.

## Out of scope
- Lists of lists; lists as function arguments (the checker refuses both).
- Providers and schema catalogues (T-016).

## Acceptance criteria
- [ ] `realm in ['life', 'nature']` is true for `'nature'` and false for `'death'` (test).
- [ ] `'flying' in tags` over a context list works; `base in [1, 2, 3]` and `base / 2 in [3/2, 5/2]` are exact (tests).
- [ ] Membership of a literal or context list performs no heap allocation (checked by code review).
- [ ] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
The checker already accepts these expressions (T-014 tests). Only evaluation is missing.
