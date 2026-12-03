# mom-rules

Rules engine: stats evaluated from a base plus ordered modifiers (architecture §5). No `std`, no floats, integers and `Fx` only.

- A stat is a query. Rules call `Rules::stat(id, &ctx)`; nothing stores a derived number.
- Phases run in the order of `Phase::ALL`. Within a phase, modifiers apply in the order given by `Modifier`'s derived `Ord` (phase, priority, source, content ID, entity ID, then the rest). Keep that field order: it is the total order.
- `Pct` operands are percentages in `Fx` (`from_int(10)` is 10%). `Pct` and `Mul` take their rounding from `Modifier.round` or else the stat's `round`. Never round implicitly (ADR-0100).
- Clamp applies after rounding. Undefined stats panic: that is a load-time bug.
- Effects (`src/effect.rs`) are data on a `Holder` in a caller-chosen slot. `EffectIndex` (`src/index.rs`) is the only path from effects to modifiers and tags: `insert`, `set`, `remove`, `remove_holder` keep the per-stat and per-tag indexes correct. Scopes that need battle, city or map data are refused (`UnsupportedScope`), never ignored. Decisions: ADR-0300, ADR-0301.
- Modifier groups (`Rules::define_group`, `Modifier.group`) merge members of one group with the same phase and op at the position of the first member. `Sum` adds `Add` and `Pct` operands; `Max` keeps the largest of `Add`, `Pct` and `Mul`. `Cap`, `Floor` and `Set` never merge. The merge rule is ADR-0190.
- Aggregates (`Rules::aggregate`, ADR-0340): sum a per-entity stat over a scope, then apply the aggregate's own base and modifiers to the total. The caller passes the entities and the aggregate subject's `StatCtx`. Aggregates have no explain trace yet.
- Hooks (`Rules::define_hook`, `src/hook.rs`, ADR-0330): `EffectIndex::raise` runs triggers on one hook in the order priority, source, content, entity, holder, slot. Actions reach state only through the caller's `ActionSink`; amounts must be integers. `OpenDecision` pauses the rest of its trigger (ADR-0351). `Restrict` is matched by command name through `EffectIndex::restriction`, which only reads (ADR-0351).

## Expression language (T-014, ADR-0200, ADR-0201)

Expressions (`src/expr/`) are parsed and type-checked at load against a schema of `Field { path, ty }`. Checking resolves field and function names and reports errors with byte spans. Evaluation is T-014a; lists and `in` are T-014b (ADR-0280): a literal list is evaluated in order and stops at the first match, and membership never allocates.

- Precedence, lowest first: `or`; `and`; `not` (prefix); `== != < <= > >= in` (non-chaining); `+ -`; `* /`; unary `-`.
- Literals: integers; rationals `N/D` with no spaces, reduced (`3/2`, `-3/2`); text in single quotes, no escapes; `true`, `false`; lists `[a, b]` of one element type, never empty.
- Decimals (`1.5`) are refused. `/` with spaces is division and yields a rational. `x / 3/4` is refused: write `x / 3 / 4` or `x / (3/4)`.
- Names are dotted paths (`spell.realm`). Functions: `min`, `max` (2 args), `clamp` (3), `abs`, `ceil`, `floor` (1). `ceil` and `floor` return integers; `min`, `max`, `abs`, `clamp` keep integers when all arguments are integers.
- Nesting is limited to 64 levels.
- Nothing here rounds. Division is exact; rounding happens at the stat boundary (ADR-0100, ADR-0200).
