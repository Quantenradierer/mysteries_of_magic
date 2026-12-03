# ADR-0390: Patch pointer selectors, matching and atomicity

Status: proposed (provisional, written by T-020)

## Context

Architecture §6 says mods patch precisely with JSON Patch (RFC 6902), "extended with key selectors for arrays, because every effect carries a `key`", and gives one example: `/effects[key=cost]/scope`. It does not say how a selector is written in a pointer, what happens when it matches zero or several elements, whether a selector can be an insertion point, whether a failing patch changes anything, or how JSON Merge Patch (RFC 7396) arrays behave next to selectors. T-020 needed each of these to implement the patch core.

## Decision

1. **Syntax.** A pointer segment is `name`, `name[field=value]` or `[field=value]`. The selector picks the array at `name` (or the current value when `name` is empty) and the one element whose member `field` is a string equal to `value`. A segment has at most one selector, at its end. Standard RFC 6901 escapes `~0` and `~1` apply to names and values; `[`, `]` and `=` in a name cannot be written.
2. **Matching.** Only string members match. Numbers, booleans and objects never match a selector. The selector must match exactly one element: zero matches and two or more matches are both errors. A patch therefore cannot silently touch the wrong effect when a key is duplicated.
3. **No insertion through a selector.** `add` with a selector as its last segment is an error, because the position of a keyed element is not defined. Inside a path (for example `/effects[key=cost]/scope`) a selector works for every operation.
4. **Other RFC 6902 rules stand.** `-` appends to an array, indices are canonical (no leading zeros), `move` and `copy` take `from`, `test` compares by JSON equality, and an empty path addresses the whole document.
5. **Atomic.** `json_patch` applies the operations to a copy and replaces the target only when every operation succeeds. The error names the failing operation index and its `path`.
6. **Merge patch arrays.** RFC 7396 replaces arrays whole. Selectors are not used in merge patches; a mod that wants to change one effect uses a JSON Patch.

## Consequences

- The pointer grammar is small and is implemented once in `mom-modhost/src/patch.rs`. A later change, such as a selector on a non-string member, changes that file and this ADR.
- Patch files (the `{target, patch}` and `{target, merge}` entries) and the conflict report use these paths. Patch files are in T-020a; the conflict report is in T-020c.
- Escaping `[` in a name would need a new rule. No content name uses it today.
