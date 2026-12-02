# ADR-0020: Value variant set and tag order

Status: proposed (provisional, written by T-005a)

## Context

Architecture §2 sketches `Value` as `Int`, `Bool`, `Str(SmolStr)`, `Id(EntityRef)`, `List`, `Map`. T-005a needs a `Value` now, for component maps and content data, but `SmolStr` and `EntityRef` are not decided yet and neither is a dependency in the workspace. The ticket names the variants `bool, int, Fx, text, list, ordered map`.

`Value` is serialised by postcard, which writes an enum's tag as the variant's index in declaration order. Every save that holds a `Value` depends on those indices, so the order is part of the save format once T-006 stores values in state.

## Decision

1. `Value` has exactly these variants, in this order: `Bool`, `Int(i64)`, `Fx(Fx)`, `Text(String)`, `List(Vec<Value>)`, `Map(BTreeMap<String, Value>)`. Tags are 0 to 5.
2. `Text` holds a `String`, not `SmolStr`. Interning or a small-string type can be added later without changing the bytes of existing text.
3. `Id(EntityRef)` is not added here. It is appended as a new variant (tag 6) when `EntityRef` is decided. Existing tags never move.
4. Variants are never reordered, renamed in the wire format, or removed. A change to an existing tag needs a migration (CLAUDE.md, "Never rename a stored ID").
5. `Map` keys are sorted (`BTreeMap`), so the bytes are canonical.

Provisional: the owner may prefer `SmolStr` or a different variant set; the most reversible choice is the one above, since nothing stores `Value` yet.

## Consequences

- `tests/serial.rs` and `tests/wasm.rs` pin the bytes of one value per variant that is in use, so an accidental reorder fails the tests.
- Adding `Id` later changes no existing bytes.
- The architecture §2 sketch is out of date for `Str` and `Id` until the owner decides; the owner should update §2 when accepting this ADR.
