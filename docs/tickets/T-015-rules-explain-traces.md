# T-015: mom-rules: explain mode and Explanation boundary types
Status: done
Epic: Core foundations
Depends on: T-013
Architecture: §5 Rules engine ("Explanation traces"), §1 Layering ("Explanations")
Requirements: — (enables LP-05 tooltips)
Tests: new unit tests

## Goal
Every stat can say why it has its value, using the same ordered modifier list as the fast path.

## Scope
- `explain(stat, ctx) -> Explanation { stat, value, scale, steps, parts }`, `ExplainStep { phase, source, label, args, op, operand, result }`.
- Labels are i18n keys; numbers are integers with a scale.
- `parts` for sub-stats (for example a total built from components).
- ts-rs derives; regenerate types.

## Out of scope
- UI rendering (T-107).

## Acceptance criteria
- [x] For every test stat, `explain(...).value == stat(...)` (property test over random modifier lists).
- [x] Steps appear in application order with running results.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Explain is never called during simulation.
