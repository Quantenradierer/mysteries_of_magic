# T-020a: mom-modhost: patch files, add, conflict report
Status: ready
Epic: Core foundations
Depends on: T-020, T-019
Architecture: §6 Mod system ("Patch semantics, load order and conflicts", "Loading is one pipeline")
Requirements: NFR-02
Tests: new unit tests (`tests/patch_files.rs`)

## Goal
Mods change existing content through patch files, add new records, and the loader reports who wrote what.

## Scope
- Patch file format: a JSON array of entries, each `{ "target": "ns:kind/name", "merge": {...} }` or `{ "target": ..., "patch": [ops] }` (ops from T-020, selectors per ADR-0390), and `{ "add": { record } }` for a new ID (error if the ID exists).
- Patches apply in load order, before interning and reference validation (`build_content`). Each patch file's records are then validated like any content.
- Conflict report: for every record and JSON path, the mods that wrote it. Two mods writing the same path is a warning that names both and the winner (the later one in load order). Warnings do not stop the load.
- The patch's `id` must not change; a patch that does is an error.

## Out of scope
- Delete (T-020b). The patch core (T-020).

## Acceptance criteria
- [ ] `add`, `merge` and `patch` entries each change content as expected (test).
- [ ] A patch on a missing target, and an `add` on an existing ID, each give one error with the mod, file and entry index (test).
- [ ] Conflict report test with two mods writing the same path: names both mods, the path and the winner (test).
- [ ] Permuted mod input gives the same patched content and the same report (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The loader today hands patch files over as bytes (ADR-0050). Written paths for the conflict report: a merge writes each leaf path it contains (`null` writes the member); a JSON Patch writes `path` (and `from` for `move`). Compare exact path strings.
