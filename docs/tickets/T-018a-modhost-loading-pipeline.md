# T-018a: mom-modhost: loading pipeline skeleton
Status: ready
Epic: Core foundations
Depends on: T-018
Architecture: §6 Mod system ("Data mods in detail", "Classic content: sources and the original data files" for the pipeline order)
Requirements: NFR-02
Tests: new unit tests

## Goal
One loading pipeline for the base content and every mod: discover, resolve, parse, and hand the records on, with no I/O in the crate.

## Scope
- Discovery: find each mod's `mod.json` in an in-memory file map (`ModFiles` from T-018); a duplicate ID is an error.
- File globs: match `content` and `patches` globs (`*`, `**`, `?`) against the mod's file map.
- Pipeline: discover → `resolve_order` (T-018) → parse the matched content files as JSON → hand the records and the patch file bytes to later stages, in load order.
- Errors name the mod, the file and the JSON error position. Manifest errors from T-018 gain the source label.
- YAML is not accepted here (ADR-0040).

## Out of scope
- Schemas, migrations and validation (T-019), patches (T-020), `base` as a dependency (T-019 decides how it is checked).

## Acceptance criteria
- [ ] Same mods in any input order give the same record hand-off (test).
- [ ] A content file that is not JSON stops the load and the report names the mod and the file (test).
- [ ] Glob matching: `**`, `*` and `?` select the expected files, and nothing outside the mod's map is read (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from T-018 (see ADR-0040). The lock is built by the pipeline's caller from the load order returned here.
