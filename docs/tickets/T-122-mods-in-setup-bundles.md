# T-122: Mods in game setup and online bundle fetch
Status: ready
Epic: Mod tooling
Depends on: T-119, T-053
Architecture: §6 Mod system ("Versions and save compatibility"), §7 Turns and multiplayer
Requirements: LP-02
Tests: new Playwright test

## Goal
Players enable data mods per game; online clients fetch exactly the bundles the lock names.

## Scope
- Import mod zips into browser storage; mod list with validation results and conflict hot spots; enable per game in setup.
- Online: the server holds bundles by content hash; clients fetch missing ones before joining; mismatched locks refused.
- Loading a save whose mods are missing: refuse, or load without a `removable` mod.

## Acceptance criteria
- [ ] Playwright: enable a sample data mod, start a game, see the changed stat.
- [ ] Online join with a missing bundle fetches it and the hashes match.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
