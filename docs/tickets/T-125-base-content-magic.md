# T-125: Base content pack: realms, spells, retorts, wizard presets
Status: blocked (owner decision ADR-0004)
Epic: Base content pack
Depends on: T-124, T-091
Architecture: §5 Rules engine, §6 Mod system
Requirements: MAG-01, MAG-03, SET-07, SET-09, SET-10
Tests: AT-MAG-01, AT-MAG-03 (rewritten)

## Goal
Design original realms, spells across every effect family, retorts and preset wizards.

## Scope
- Design note with the realm list, spell counts per rarity, ultimate spell, retorts and presets; owner approval.
- Records in `data/base-content`; spell ranks table.

## Acceptance criteria
- [ ] Owner approval recorded; pack validates; rewritten AT-MAG-01/03 pass.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
