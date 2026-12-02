# T-018: mom-modhost: manifests, load order, ruleset lock
Status: done
Epic: Core foundations
Depends on: T-005a
Architecture: §6 Mod system ("Manifest", "Patch semantics, load order and conflicts", "Data mods in detail")
Requirements: NFR-02, LP-02
Tests: new unit tests

Split: the loading pipeline (discovery, file globs, JSON parse, hand-off) moved to T-018a, because this ticket with the pipeline came to about 770 lines with tests. See ADR-0040.

## Goal
Manifests and the load order of mods, ending in a deterministic ruleset lock.

## Scope
- New crate `crates/mom-modhost` (`CLAUDE.md`).
- Manifest parsing (`id`, `version`, `tier`, `engine`, `schemaVersion`, `dependsOn`, `conflicts`, `loadAfter`/`loadBefore`, `affectsSim`, `content` and `patches` globs as strings only).
- Resolver: semver checks, declared conflicts, topological order with ties by mod ID.
- `RulesetLock { engine, mods: [{ id, version, contentHash }], options }` and its hash.

## Out of scope
- Discovery, file globs, JSON parsing of content and the pipeline (T-018a).
- Schemas and validation (T-019), patches (T-020).

## Acceptance criteria
- [x] Load order identical for permuted inputs (test).
- [x] Unsatisfied range and declared conflict stop the load with a report naming both mods.
- [x] Lock hash changes when any content byte changes, and only then (test).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Only `affectsSim` mods enter the lock.
