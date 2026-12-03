# T-016: mom-rules: effect providers, per-stat index, grants
Status: done
Epic: Core foundations
Depends on: T-014a, T-014b
Architecture: §5 Rules engine ("Collecting and ordering modifiers", worked example 5)
Requirements: NFR-02, UNT-06
Tests: new unit tests

## Goal
Find the live modifiers for a context from content and state, and grant tags. Aggregate stats (sums over a scope) are split off to T-016a.

## Scope
- `Effect` enum (Modifier, Grant, Trigger placeholder, Restrict placeholder) deserialised from content with `key`, `scope`, `when`.
- Providers: entity definition, its components, enchantments on it, its owner's traits, world-scoped effects; a per-stat index updated from patches.
- `Grant` tags (abilities, immunities) with `has_tag` queries.
- `Scope` variants from §5 (the enum has all twelve; matching covers the seven that need only holder and owner data, see Notes).
- Aggregate stats: moved to T-016a.

## Out of scope
- Hooks and triggers (T-017); memo caching (T-116).

## Acceptance criteria
- [x] Test: an effect granted by a unit definition, an item-like component and a world effect evaluate through one code path (UNT-06 mechanic).
- [ ] Aggregate test: moved to T-016a.
- [x] Index stays correct after create/delete/set patches (test).
- [x] Grants: `has_tag` true only while a live grant reaches the subject (test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass (checked on the branch before merge).

## Notes
Item and spell providers are just more providers; later tickets register them.

## Split and results

- Built: `Effect` (Modifier, Grant, Trigger and Restrict placeholders), `Scope`, `Holder`, `TagId`, `EffectIndex` with insert, set, remove, remove_holder, `modifiers` and `has_tag`. Code: `crates/mom-rules/src/effect.rs`, `index.rs`, tests in `crates/mom-rules/tests/providers.rs`.
- Not built here, in the content loader instead: deserialising `Effect` from content JSON (T-019 owns the schema and reference checks; `key` is a `ContentId`, and labels come from `define_label`).
- Scope matching: `World`, `Self_`, `Owner`, `OwnerUnits`, `AllUnits`, `AllWizards`, `OtherWizards`. `Target`, `OwnerCities`, `Side`, `EnemySide` and `Aura` return `ProviderError::UnsupportedScope` until their data exists. Decisions are in ADR-0300 and ADR-0301 (provisional).
- Aggregate stats (sum over a scope, then phases, then floor 0) are T-016a. T-066 depends on T-016a.
- Golden hashes: unchanged. `mom-core` does not depend on the new code.
