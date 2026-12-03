# T-020a: mom-modhost: patch files and add
Status: done
Epic: Core foundations
Depends on: T-020, T-019
Architecture: §6 Mod system ("Patch semantics, load order and conflicts", "Loading is one pipeline")
Requirements: NFR-02
Tests: `tests/patch_files.rs`; ADR-0410

## Goal
Mods change existing content through patch files and add new records; errors name the mod, file and entry.

## Scope
- Patch file format: a JSON array of entries, each `{ "target": "ns:kind/name", "merge": {...} }` or `{ "target": ..., "patch": [ops] }` (ops from T-020, selectors per ADR-0390), and `{ "add": { record } }` for a new ID (error if the ID exists).
- Patches apply in load order, before interning and reference validation (`build_content`). Each patch file's added records are then validated like any content.
- The patch's `id` must not change; a patch that does is an error.

## Out of scope
- Conflict report: T-020c (write rules in ADR-0410).
- Delete (T-020b). The patch core (T-020).

## Acceptance criteria
- [x] `add`, `merge` and `patch` entries each change content as expected (test).
- [x] A patch on a missing target, and an `add` on an existing ID, each give one error with the mod, file and entry index (test).
- [x] Permuted mod input gives the same patched content (test). The report part is in T-020c.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from the original scope to keep the branch near the size budget: the conflict report (writes per record and path, the warning and the winner) is T-020c. The loader hands patch files over as bytes (ADR-0050); this ticket parses them.
