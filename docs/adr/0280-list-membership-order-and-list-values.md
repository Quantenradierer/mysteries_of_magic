# ADR-0280: List membership order and list value representation

Status: proposed (provisional, written by T-014b)

## Context

T-014b adds list values and `in`. The docs say membership must not allocate for a literal or context list, and that `Value` stays covariant in its lifetime, but they do not say in what order list items are evaluated, whether evaluation stops at the first match, or how a runtime list is stored.

## Decision

1. **Items of a literal list are evaluated in order, and evaluation stops at the first match.** A later item is never evaluated once the needle has matched, so `base / 2 in [1/2, base / 0]` is true for `base = 1` and a division error for `base = 2`. This matches the short-circuit rule for `and` and `or` (ADR-0250).
2. **A context list is searched in place.** `in` borrows the list from the context; it does not copy it.
3. **`Value::List` holds `Rc<[Value<'a>]>`.** Cloning a context value shares its elements. `Value` is no longer `Copy`.
4. **A list literal evaluated on its own** (not as the right side of `in`) builds one `Rc` slice. That allocates, which is acceptable because only membership is required not to.

## Consequences

- Membership never allocates, so a rule that tests `realm in ['life', 'nature']` in a hot loop stays cheap.
- Errors from list items are raised only for items reached before the first match. Content authors who rely on a later item erroring must not write one.
- If the owner prefers every item to be evaluated, only `member` in `crates/mom-rules/src/expr/eval.rs` changes.
