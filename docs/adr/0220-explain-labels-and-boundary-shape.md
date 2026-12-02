# ADR-0220: Explain labels and boundary shape

Status: proposed (provisional, written by T-015)

## Context

Architecture §5 defines `Explanation` and `ExplainStep` with `label: I18nKey` and `args: Vec<Value>`, but the docs do not say where a step's label comes from. `Modifier` is `Copy` and carries only numeric IDs, so it cannot hold a string. The docs also do not say how `i64` values cross the boundary, and `Value` has no TypeScript form.

## Decision

1. **Labels come from a registry per content ID.** `Rules::define_label(ContentId, I18nKey)` registers one key per content ID and refuses duplicates. Content loading (T-019 and later) fills it. An unlabelled modifier gets the fallback key `explain.modifier` with its content ID as the single argument, so an explanation is never missing a step.
2. **Built-in steps have fixed keys.** `explain.base` (the base value), `explain.round` (the stat's rounding), `explain.clamp.min` and `explain.clamp.max` (the clamp, recorded as a floor then a cap). These keys belong to the core and need UI strings.
3. **Args are `Vec<i64>`, not `Vec<Value>`.** Labels take integers, and the UI formats them with the scale. Text arguments would be i18n keys themselves. This avoids putting `mom_std::Value` on the TypeScript boundary.
4. **`i64` crosses as `number`.** Fixed-point values here stay far below 2^53, so the TypeScript side uses `number`. This differs from ADR-0006 (u64 as string) and ADR-0140 (gold as string). If the owner prefers strings for explain values, change the `ts(type)` attributes in `crates/mom-rules/src/explain.rs` only; the wire shape is otherwise unchanged.
5. **Explain runs the same loop as `stat`.** `Rules::stat` and `Rules::explain` share one private function, and explain only adds recording. The two cannot disagree by construction, and a property test checks it.
6. **No feature gate.** Only `mom-rules`'s `ts` feature changes what is compiled for export. `mom-core` depends on `mom-rules` only as a dev-dependency, so the shipped WASM does not contain this code today. When a crate that ships to WASM uses `Rules::explain`, measure the WASM budget again.

## Consequences

- `parts` (sub-stats) is an empty vector until a stat defines components. Its shape is set; its builder is not.
- Labels are per content ID. A modifier that needs a per-entity label would need a different key source; this ADR does not cover that case.
- `Explanation.scale` is `3` (`Fx::SCALE` is 1000). A `Pct` operand is a percentage in the same raw units, so the UI must check `op` before formatting `operand`.
