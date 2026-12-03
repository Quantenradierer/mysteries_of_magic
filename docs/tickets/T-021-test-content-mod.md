# T-021: data/test-content: neutral test data mod through the public loader
Status: ready
Epic: Core foundations
Depends on: T-019a
Architecture: §6 Mod system ("Data mods in detail"), §16 Roadmap ("Build first" item 7)
Requirements: NFR-02
Tests: loader test, AT-NFR-02 groundwork

## Goal
Neutral test content, loaded exactly like any mod, for engine tests and the vertical slice.

## Scope
- `data/test-content/mod.json` + `content/*.json` with generic IDs: one race (`test:race/plainsfolk`), two melee units (`test:unit/spearman`, `test:unit/swordsman`), three buildings (`test:building/barracks`, `test:building/granary`, `test:building/market`), three land terrains (`test:terrain/plain`, `forest`, `mountain` costing 1 / 2 / 3) plus ocean, and the `ruleConstants` the slice needs.
- A loader test in `mom-modhost` that loads it from disk via a test helper and checks counts.
- `data/test-content/README.md`: what each record is for.

## Out of scope
- Anything transcribed from the spec's reference tabs (forbidden until ADR-0004 decides; see README).

## Acceptance criteria
- [ ] Loads with zero errors and zero warnings.
- [ ] Records carry a `provenance` field (`source: "test"`).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Later tickets add test records they need (for example `test:unit/archer`, `test:retort/…`); keep names generic.
