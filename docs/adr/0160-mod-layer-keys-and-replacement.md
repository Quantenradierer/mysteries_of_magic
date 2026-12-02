# ADR-0160: mod layer keys are strings, and adding a key replaces it

Status: proposed (provisional, written by T-010a)

## Context

Architecture §9 sketches `MapState::ext` as `BTreeMap<LayerKey, Layer>`, but `LayerKey` is the enum of core layers (terrain, flags, special, site). Mod layers are named by content keys such as `seasons:snow` and `tactics:height`, which mods declare in data (T-019). T-010a's ticket asks for `ext: BTreeMap<String, Layer>`.

The docs also do not say what happens when a key is added twice, or how a key is validated. T-010a adds only the storage and the length check; declaring layers and writing them through `Tx` come later.

## Decision

1. **Keys are `String`**, ordered by `BTreeMap`, so the canonical bytes are fixed. Validation of the `namespace:name` form belongs to the data loader (T-019), not to `MapState`.
2. **`add_ext_layer` replaces** an existing layer with the same key and returns `Ok`. It refuses only a length that is not `total_tiles()` (`MapError::LayerLength`), and then stores nothing.
3. **No removal method yet.** Removal is a plain `ext.remove(key)` on the public field. T-019 or T-020 adds a declared-layer API if needed.

Replacement is the most reversible choice: a later rule that refuses duplicates is a one-line check, while the reverse would be a behaviour change for callers that already rely on replacement.

## Consequences

- Mod layers are part of the canonical bytes and the map hash. Adding one changes the hash, and removing it restores the previous hash (tested in `crates/mom-map/tests/ext.rs`).
- The golden hashes were re-recorded because the empty `ext` map is a new field in the positional postcard encoding (see `fixtures/golden-replay.json`).
- The owner should confirm the `String` key type against the §9 sketch and the replacement rule.
