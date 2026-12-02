# T-124: Base content pack: world, races, normal units, buildings
Status: blocked (owner decision ADR-0004)
Epic: Base content pack
Depends on: T-069, T-073
Architecture: §6 Mod system ("Classic is a data mod" — reframed by ADR-0004)
Requirements: NFR-02, CTY-16, CTY-17, UNT-01, WLD-06, WLD-09
Tests: AT-CTY-14, AT-UNT-01 (rewritten against the new pack)

## Goal
Design original terrain, specials, sites, races, normal units and buildings for the base game, with the owner.

## Scope
- A design note (`docs/content/world-and-races.md`) the owner approves: themes, race list, roster sizes, building tree, balance targets.
- `data/base-content` records for world, races, units, buildings with provenance `source: "original"`.
- Rewrite the content-named ATs that compare against reference tabs so they compare against this pack.

## Out of scope
- Anything copied or renamed from the spec's reference tabs.

## Acceptance criteria
- [ ] Owner approval recorded in the design note.
- [ ] Pack validates with `momod validate`; scenarios for AT-CTY-14 and AT-UNT-01 use it.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
