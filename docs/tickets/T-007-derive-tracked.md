# T-007: mom-derive: #[derive(Tracked)] generates recording setters
Status: ready
Epic: Core foundations
Depends on: T-006
Architecture: §2 Game state model ("Writes, patches and diffs")
Requirements: —
Tests: new unit tests, golden replay unchanged

## Goal
Remove hand-written setters: a derive macro generates typed writers that apply the write and append a patch op with the previous value.

## Scope
- New proc-macro crate `crates/mom-derive` (with `CLAUDE.md`).
- `#[derive(Tracked)]` on entity structs generates `XWriter` with `set_<field>` methods and field keys for `PatchOp::Set`.
- Component map (`c: Components`) writes via `set_component(key, Value)`.
- Replace the hand-written setters from T-006.

## Out of scope
- Change-notification subscriptions for derived caches (T-116).

## Acceptance criteria
- [ ] A write through a generated setter produces exactly one `Set` op whose inverse restores the field.
- [ ] Golden hashes unchanged (pure refactor).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Keep the macro output readable (`cargo expand` in the PR description for one struct).
