# mom-rules

Rules engine: stats evaluated from a base plus ordered modifiers (architecture §5). No `std`, no floats, integers and `Fx` only.

- A stat is a query. Rules call `Rules::stat(id, &ctx)`; nothing stores a derived number.
- Phases run in the order of `Phase::ALL`. Within a phase, modifiers apply in the order given by `Modifier`'s derived `Ord` (phase, priority, source, content ID, entity ID, then the rest). Keep that field order: it is the total order.
- `Pct` operands are percentages in `Fx` (`from_int(10)` is 10%). `Pct` and `Mul` take their rounding from `Modifier.round` or else the stat's `round`. Never round implicitly (ADR-0100).
- Clamp applies after rounding. Undefined stats panic: that is a load-time bug.
- Modifier groups (`Rules::define_group`, `Modifier.group`) merge members of one group with the same phase and op at the position of the first member. `Sum` adds `Add` and `Pct` operands; `Max` keeps the largest of `Add`, `Pct` and `Mul`. `Cap`, `Floor` and `Set` never merge. The merge rule is ADR-0190.
