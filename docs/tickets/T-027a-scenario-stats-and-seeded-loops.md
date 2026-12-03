# T-027a: mom-scenarios: stat assertions, explain checks and seeded statistical loops
Status: ready
Epic: Core foundations
Depends on: T-027, T-029
Architecture: §13 Testing ("Statistical ATs", "Stat tests")
Requirements: —
Tests: framework for the statistical and stat ATs (AT-CMB-07, AT-EVT-01, AT-ECO-14, AT-CMB-04)

## Goal
The scenario builder checks stat values and their explanations, and runs seeded loops with a stated tolerance.

## Scope
- `Scenario::expect_stat(&query).eq(..).explain_includes(..)` over the `mom-rules` stat API, with the classic stats from T-029.
- `Scenario::seeded(seeds, |seed| …)` loops with a tolerance written in the scenario (for example 30% ± 1% over 10,000 rounds).
- Debug setup through `Command::Debug` helpers (gold, units, RNG streams) in the builder.

## Out of scope
- JSON/YAML data scenarios (T-119).
- Turning the statistical ATs into scenarios: each lands with its own ticket and removes its `excluded.toml` entry.

## Acceptance criteria
- [ ] A stat scenario on test content checks a value and an explanation fragment.
- [ ] A seeded loop fails when the rate is outside its tolerance, and passes inside it.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Split from T-027 (no stat registry existed in the first slice).
