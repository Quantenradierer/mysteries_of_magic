# T-016: mom-rules: effect providers, per-stat index, grants, aggregate stats
Status: ready
Epic: Core foundations
Depends on: T-014a, T-014b
Architecture: §5 Rules engine ("Collecting and ordering modifiers", worked example 5)
Requirements: NFR-02, UNT-06
Tests: new unit tests

## Goal
Find the live modifiers for a context from content and state, and support per-entity stats summed into empire totals.

## Scope
- `Effect` enum (Modifier, Grant, Trigger placeholder, Restrict placeholder) deserialised from content with `key`, `scope`, `when`.
- Providers: entity definition, its components, enchantments on it, its owner's traits, world-scoped effects; a per-stat index updated from patches.
- `Grant` tags (abilities, immunities) with `has_tag` queries.
- Aggregate stats: sum a per-entity stat over a scope, then run their own phases.
- `Scope` variants from §5.

## Out of scope
- Hooks and triggers (T-017); memo caching (T-116).

## Acceptance criteria
- [ ] Test: an effect granted by a unit definition, an item-like component and a world effect evaluate through one code path (UNT-06 mechanic).
- [ ] Aggregate test: per-unit upkeep summed, then a `pct` on the total, then `floor 0`.
- [ ] Index stays correct after create/delete/set patches (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Item and spell providers are just more providers; later tickets register them.
