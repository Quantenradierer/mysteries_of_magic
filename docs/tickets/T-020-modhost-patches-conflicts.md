# T-020: mom-modhost: merge and JSON Patch with key selectors
Status: done
Epic: Core foundations
Depends on: T-019
Architecture: §6 Mod system ("Patch semantics, load order and conflicts")
Requirements: NFR-02
Tests: `tests/patch.rs`; ADR-0390

## Goal
The patch core: JSON Merge Patch and JSON Patch with key selectors, as pure functions on JSON values. Applying patch files to content, add, the conflict report and delete are in T-020a, T-020c and T-020b.

## Scope
- JSON Merge Patch (RFC 7396) on `serde_json::Value`.
- JSON Patch (RFC 6902, all six operations) extended with `name[field=value]` selectors (ADR-0390). Atomic: a failing patch changes nothing.

## Out of scope
- Patch files and their entries, add: T-020a. The conflict report: T-020c.
- Delete only when unreferenced: T-020b.
- Mod browser UI.

## Acceptance criteria
- [x] Tests for each operation, including a key-selector patch on an effect list (`tests/patch.rs`).
- [ ] Conflict report test with two mods writing the same path: moved to T-020c.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from the original scope (add, merge, JSON Patch, delete, conflict report) to keep the branch near the size budget. The pipeline piece is T-020a; it runs patches before interning and validation of references, as the architecture says. Its open decisions are ADR-0390 (pointer selectors, matching, atomicity).
