# T-018: mom-modhost: manifests, load order, loading pipeline, ruleset lock
Status: ready
Epic: Core foundations
Depends on: T-005a
Architecture: §6 Mod system ("Manifest", "Patch semantics, load order and conflicts", "Data mods in detail")
Requirements: NFR-02, LP-02
Tests: new unit tests

## Goal
One loading pipeline for the base content and every mod, ending in a deterministic ruleset lock.

## Scope
- New crate `crates/mom-modhost` (`CLAUDE.md`).
- Manifest parsing (`id`, `version`, `tier`, `engine`, `schemaVersion`, `dependsOn`, `conflicts`, `loadAfter`/`loadBefore`, `affectsSim`, file globs).
- Resolver: semver checks, declared conflicts, topological order with ties by mod ID.
- Pipeline skeleton: discover → order → parse JSON (YAML accepted) → hand records to later stages; mod sources from an in-memory file map (no I/O in the crate).
- `RulesetLock { engine, mods: [{ id, version, contentHash }], options }` and its hash.

## Out of scope
- Schemas and validation (T-019), patches (T-020).

## Acceptance criteria
- [ ] Load order identical for permuted inputs (test).
- [ ] Unsatisfied range and declared conflict stop the load with a report naming both mods.
- [ ] Lock hash changes when any content byte changes, and only then (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Only `affectsSim` mods enter the lock.
