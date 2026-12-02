# T-007a: mom-core: component map on entity rows, set_component(key, Value)
Status: ready
Epic: Core foundations
Depends on: T-007, T-005a
Architecture: §2 Game state model (`Unit.c: Components`, `Value`), §2 "Writes, patches and diffs"
Requirements: —
Tests: new unit tests; golden hashes re-recorded on purpose (state bytes change)

## Goal
Split off T-007. Entity rows carry a component map, and writes to it go through the same recording setters as the other fields.

## Scope
- `Components` = ordered map from component key to `Value` (T-005a), stored on the rows that need it (first `Unit`).
- Generated writer method `set_component(key, Value)` (or a hand-written method on the writer if the derive cannot express it), recording one `Set` op with a field key.
- Golden hashes re-recorded in `fixtures/golden-replay.json` on this branch, with the reason in the commit message: adding a field changes the canonical bytes of every `Unit`.

## Out of scope
- Component keys as a registry or interned IDs (decided with the content tickets).

## Acceptance criteria
- [ ] `set_component` produces one `Set` op whose inverse restores the previous component map.
- [ ] Golden hashes re-recorded on purpose, with the reason in the commit message.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Reason for the split: T-007 is a pure refactor, and this part is not (it changes state bytes).
