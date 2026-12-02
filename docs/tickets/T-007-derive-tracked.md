# T-007: mom-derive: #[derive(Tracked)] generates recording setters
Status: done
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
- Replace the hand-written setters from T-006 (`set_turn`, `set_counter`, `set_unit_pos`).
- Split off to T-007a: the component map (`c: Components`) and `set_component`. It needs a new field on entity rows, which changes the state bytes and so the golden hashes.

## Out of scope
- Change-notification subscriptions for derived caches (T-116).

## Acceptance criteria
- [x] A write through a generated setter produces exactly one `Set` op whose inverse restores the field.
- [x] Golden hashes unchanged (pure refactor).
- [x] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Keep the macro output readable (`cargo expand` in the PR description for one struct).
Decisions made here are proposed in ADR-0060 (`Set` names a field or a whole row) and ADR-0061 (field numbers in declaration order, `XWriter::new(tx, key)`).
