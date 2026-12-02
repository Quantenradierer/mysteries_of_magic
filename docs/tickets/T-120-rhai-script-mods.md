# T-120: Rhai script mods: ModApi, hooks, wraps, budgets
Status: ready
Epic: Mod tooling
Depends on: T-003, T-119
Architecture: §6 Mod system ("Choosing the script language", ADR-02), §4 Determinism ("Deterministic scripts")
Requirements: LP-02, NFR-03
Tests: new script determinism tests

## Goal
Tier-2 mods bind Rhai functions to hooks and rule functions through a language-neutral `ModApi`.

## Scope
- `ModApi` trait and Rhai bindings (stat, get, set declared fields, has_tag, add_enchantment, rng on the mod's stream, emit).
- Manifest `scripts` section: hooks, `around`/`replace` of named rule functions, new commands (`Command::Mod`), AI scoring hooks.
- Per-call and per-turn operation budgets; exceeding disables the mod for the game through a logged event.
- Sample script mod in `mods/samples/` replayed in the native/WASM matrix.

## Acceptance criteria
- [ ] Sample mod gives identical hashes natively, under Node and in three browsers.
- [ ] Runaway script disables the mod at the same command on every target.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
