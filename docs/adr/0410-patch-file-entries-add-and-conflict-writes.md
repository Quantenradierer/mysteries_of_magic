# ADR-0410: Patch file entries, add and conflict-report writes

Status: proposed (provisional, written by T-020a)

## Context

Architecture §6 says mods change content through patch files: merges, precise JSON Patches with key selectors, new records, and a conflict report that names the mods that wrote the same path. It does not say what an entry looks like on disk, where an added record lives until `build_content` validates it, how a patch on another mod's record is ordered, or which operations count as writes. T-020a needed each of these to build patch files and `add`. The conflict report is split out as T-020c, but its write rules are decided here so the follow-up does not reopen them.

## Decision

1. **A patch file is a JSON array of entries.** Each entry has exactly one form: `{ "add": record }`, `{ "target": "ns:kind/name", "merge": object }`, or `{ "target": ..., "patch": [ops] }`. Any other shape is an error on that entry. A file that is not a JSON array is a file error.
2. **Patches run as one step after loading.** `apply_patches(&mut [LoadedMod])` runs after `load_mods` and before `build_content`. Every mod's content is in place first, so a patch can target a record of any loaded mod. Patch files run in load order, then in path order within a mod, and entries run in file order.
3. **Added records go into a new content file.** The first `add` in a patch file creates a content file named after the patch file, and the records of that patch file follow in order. `build_content` then validates them like any content, so an error on an added record names the patch file and its index.
4. **An added ID must be new** at the point it is added in load order. A repeat of an ID defined earlier, in content or in an earlier patch, is an error on the adding entry. A repeat within the same load (two content files) is left to `build_content`.
5. **A patch cannot change the ID.** After a merge or a JSON Patch the record's `id` must still equal the target. Removing it (`null` merge, `remove` op) is also a change.
6. **Errors name the place.** `ModError::Patch` carries the mod, the source label, the file and the 0-based entry index. A non-empty target leads the reason, for example `test:unit/ghost: no record has this ID`. JSON Patch failures keep the operation index inside the reason. `ModError::PatchFile` covers invalid JSON and a non-array file.
7. **Conflict-report writes (for T-020c).** A write is recorded per record ID and exact pointer string, and the writers of each pair are kept in load order, the last one winning:
   - a merge writes each leaf path of its patch (an object recurses; any other value is a leaf, so `null` writes the member and an array is written whole; an empty object writes nothing);
   - an `add` writes each leaf path of the new record;
   - a JSON Patch writes the `path` of each operation, except `test`, which checks and writes nothing; a `move` also writes its `from`.
   Paths are compared as exact strings: `/effects[key=cost]/scope` and `/effects/0/scope` are different paths.

## Consequences

- `patch_files.rs` implements points 1 to 6. `tests/patch_files.rs` pins the add, merge and patch results, the missing-target and duplicate-ID errors with their location, the ID rule, malformed entries and the permuted-input content.
- Point 7 is not implemented yet; T-020c builds the report on it.
- Deleting records (T-020b) reuses the same entry parser and the same ID rule.
- Golden replay hashes are unchanged: nothing in `mom-core` or `mom-std` changed, and `mom-modhost` is not in the WASM core build.
- If the owner prefers added records to live in the patching mod's own content files, or the conflict report to ignore `add`, point 3 or 7 changes; both are local to `patch_files.rs` and the report.
