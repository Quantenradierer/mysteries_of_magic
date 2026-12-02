# ADR-0100: Stat modifier arithmetic (clamp, intermediate rounding, percent scale)

Status: proposed (provisional, written by T-013)

## Context

Architecture §5 gives the phase order and ops for stats, but leaves open where clamping happens, how intermediate fractions (percent and multiply) are rounded, and what a percentage operand means. These decide rule results, so `mom-rules` needs a choice before T-014 and T-016 build on it.

## Decision

1. **Clamp is last.** A stat's `clamp` applies after its `round`, so bounds are compared with whole-unit results.
2. **Round phase.** The stat's rounding happens when the `round` phase begins, which rounds the value to whole units. Modifiers in the `round` phase apply after that rounding.
3. **Intermediate rounding is named per modifier.** `Pct` and `Mul` take `Modifier.round`. When it is `None`, the stat's own rounding is used. There is no hidden default.
4. **Percent scale.** A `Pct` operand is a percentage in `Fx`: `Fx::from_int(10)` is 10%. The value changes by `value * operand / 100000` in milli-units, rounded with the chosen mode.
5. **Total order** is the derived `Ord` on `Modifier`: phase, priority, source rank, content ID, entity ID, then the rest. Lower applies first. The result is independent of the input list order.

Groups and their aggregation (sum or max within a group) are deferred to T-013a, and their merge rule is part of that ticket.

Everything here is the most reversible choice. The owner can change it before T-014 relies on it.

## Consequences

- Changing the intermediate rounding rule changes rule results, so the golden hashes and stat tests must change with it.
- `Rounding` now derives `Ord` and `Hash` (`mom-std`) so the modifier order is derived, not hand-written. This does not change any encoding.
- Content and load code must refuse inverted clamps and duplicate stats (done in `Rules::define_stat`).
