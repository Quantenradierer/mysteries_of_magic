# T-020b: mom-modhost: delete records only when unreferenced
Status: done
Epic: Core foundations
Depends on: T-020a, T-019a
Architecture: §6 Mod system ("Patch semantics, load order and conflicts")
Requirements: NFR-02
Tests: new unit tests (`tests/patch_delete.rs`)

## Goal
A mod can remove a record, but only when nothing still refers to it.

## Scope
- Patch entry `{ "target": "ns:kind/name", "delete": true }`.
- Refused with an error naming the referencing records and their JSON paths, unless the same patch set also changes every reference (a patch in the same mod or a later one in load order that removes the reference).
- Reference fields come from the reference checks in T-019a.

## Out of scope
- Cascading deletes. Mod browser UI.

## Acceptance criteria
- [x] Delete of an unreferenced record succeeds (test).
- [x] Delete of a referenced record is refused, naming each referrer and path (test).
- [x] Delete plus a reference-removing patch in the same set succeeds (test).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from T-020 because the check needs reference fields known to T-019a.

Decisions are in ADR-0450 (provisional): shape, check after the whole patch set, referrer rules.
