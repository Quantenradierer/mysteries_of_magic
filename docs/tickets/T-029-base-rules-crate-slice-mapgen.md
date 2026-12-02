# T-029: mom-rules-classic skeleton and slice map generator
Status: ready
Epic: Vertical slice
Depends on: T-021, T-023, T-012
Architecture: §5 Rules engine (rule functions), §9 Map ("Map generators"), §15 Project structure
Requirements: WLD-02, NFR-02
Tests: new generator tests

## Goal
A home for the base ruleset's Rust rule functions and a small generated one-plane map for the slice.

## Scope
- New crate `crates/mom-rules-classic` (`CLAUDE.md`): registers stats, rule functions and phase bodies by name with `mom-rules` / `mom-session`.
- `MapGenerator` trait (`id`, `params_schema`, `generate(params, rng, rules, tx, progress)`).
- Slice generator: one plane, configurable small size (default 30 × 20), east–west wrap, land blobs and the three test land terrains plus ocean, on the `mapgen` stream only.

## Out of scope
- The full generator (T-058 – T-060).

## Acceptance criteria
- [ ] Same seed ⇒ same map hash natively and in WASM; different seed ⇒ different map.
- [ ] Land share within a configured band (test over 20 seeds).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The crate name follows architecture §15; ADR-0004 may rename it to the base ruleset. Do not add rule data in Rust: numbers live in content.
