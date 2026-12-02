# T-126: Base content pack: heroes, items, creatures, AI profiles, events
Status: blocked (owner decision ADR-0004)
Epic: Base content pack
Depends on: T-125, T-101, T-103
Architecture: §6 Mod system, §8 AI architecture
Requirements: HER-03, ITM-02, UNT-10, AI-01, EVT-04
Tests: AT-HER-04 and other content-named ATs (rewritten)

## Goal
Complete the original pack: heroes, item types and powers, summoned creatures, AI profiles and events; finish rewriting content-named ATs.

## Scope
- Design note and owner approval; records in `data/base-content`.
- Update `crates/mom-scenarios/excluded.toml`: every AT excluded for "names original content" is rewritten or explicitly dropped by the owner.

## Acceptance criteria
- [ ] Owner approval recorded; pack validates; rewritten ATs pass.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
