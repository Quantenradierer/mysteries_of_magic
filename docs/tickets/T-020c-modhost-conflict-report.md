# T-020c: mom-modhost: conflict report
Status: ready
Epic: Core foundations
Depends on: T-020a
Architecture: §6 Mod system ("Patch semantics, load order and conflicts")
Requirements: NFR-02
Tests: new tests in `tests/patch_files.rs` (or `tests/conflicts.rs`); ADR-0410

## Goal
The loader reports who wrote what: two mods writing the same record path is a warning that names both and the winner.

## Scope
- `apply_patches` records each write per record ID and exact pointer string, with the mods in load order, using the write rules of ADR-0410 point 7 (merge writes each leaf, `add` writes each leaf of the new record, a JSON Patch writes `path` except `test`, and `from` of a `move`).
- A pair written by two or more mods is a `Conflict { record, path, mods, winner }`, winner = the last mod in load order. Returned from `apply_patches`; warnings do not stop the load.

## Out of scope
- Showing hot spots in the mod browser (UI, later ticket).
- Delete (T-020b).

## Acceptance criteria
- [ ] Conflict report test with two mods writing the same path: names both mods, the path and the winner (test).
- [ ] A path written by one mod, and paths that differ only in selector spelling, are not reported (test).
- [ ] Permuted mod input gives the same report (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
T-020a applies patches and the ID rule; this ticket adds the report on top of the same apply loop. An `add` by one mod followed by a merge by a later mod on the same leaf is a conflict on the added record.
