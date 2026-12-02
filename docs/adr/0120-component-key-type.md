# ADR-0120: Component keys are strings in a plain ordered map

Status: proposed (provisional, written by T-007a)

## Context

Architecture §2 says a unit carries an open component map, `c: Components` (`BTreeMap<ComponentKey, Value>`), that data mods extend. It does not say what a `ComponentKey` is. Content IDs are namespaced strings that saves store (§2, "Entities and IDs"), and interning to indices is for content tickets. T-007a puts the map on `Unit` but leaves the key registry and interned IDs out of scope.

## Decision

1. `ComponentKey = String`, a namespaced content ID such as `test:c/a`. `Components = BTreeMap<ComponentKey, Value>`, so iteration and canonical bytes are ordered by key.
2. No registry or interning yet. A later ticket can swap the alias for an interned `u16` (like `DefId`) and convert at load. That changes stored bytes, so it needs a migration, which is why it waits for the content tickets.
3. `set_component` is hand-written on the generated `UnitWriter`. It clones the map, inserts the key, and calls the generated `set_c`, so one call is one `Set` op on field `c` whose inverse restores the whole previous map.

## Consequences

- Patch ops for components name field `c`, not the single key. Fine-grained diffs per component would need a new op shape; that waits until a feature needs it.
- Every unit's canonical bytes change (the map adds a length prefix even when empty). The golden hashes were re-recorded in T-007a.
