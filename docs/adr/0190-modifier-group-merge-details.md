# ADR-0190: Modifier group merge details (rounding, undefined groups)

Status: proposed (provisional, written by T-013a)

## Context

ADR-0100 defers groups to T-013a and says "the merge rule is part of that ticket". The ticket fixes which ops merge under `Sum` and `Max` and where the merged step sits. Two details are not decided by the docs:

1. A merged `Pct` or `Mul` step has one `round`. Members can carry different `Modifier.round` values.
2. A modifier names a group that was never defined with `define_group`.

Both change rule results or failure modes, so they need a choice before T-014 and T-016 build on groups.

## Decision

1. **Merged step rounding is the first member's.** Members are sorted by the total order (ADR-0100), so "first" is deterministic and does not depend on input order. The merged step uses that member's `round`, or the stat's rounding when it is `None`, the same fallback as an ungrouped modifier. Members with other rounding modes still merge into that one step. The shuffle test relies on this.
2. **Undefined group panics** in `Rules::stat`, the same as an undefined stat: a load-time bug, not a rule. The load code (T-019) should check group references before a game starts.
3. **Duplicate groups are refused** by `Rules::define_group` with `RulesError::DuplicateGroup`, as duplicate stats are.
4. **Merge key** is (group, phase, op). Members with the same group but different phase or op never merge.

## Consequences

- If the owner prefers that members with different `round` values are refused at load time, change decision 1 to a load error. Rule results for mixed-rounding groups are then undefined.
- Changing decision 1 changes results only for grouped `Pct` and `Mul` with mixed rounding. No golden hash uses groups yet.
- `Modifier` gained a last field `group`. Literals that build a `Modifier` need `group: None`.
