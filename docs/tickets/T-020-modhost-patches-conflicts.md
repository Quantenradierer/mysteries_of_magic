# T-020: mom-modhost: add, merge and JSON Patch with key selectors, conflict report
Status: ready
Epic: Core foundations
Depends on: T-019
Architecture: §6 Mod system ("Patch semantics, load order and conflicts")
Requirements: NFR-02
Tests: new unit tests

## Goal
Mods change existing content precisely, and the loader reports who wrote what.

## Scope
- Add (error if the ID exists), merge (RFC 7396), patch (RFC 6902) extended with `[key=…]` array selectors, delete only when unreferenced.
- Per record and JSON path: list of mods that wrote it; same-path writes become warnings naming both and the winner.

## Out of scope
- Mod browser UI.

## Acceptance criteria
- [ ] Tests for each operation, including a key-selector patch on an effect list.
- [ ] Conflict report test with two mods writing the same path.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Patches apply before interning and validation of references.
