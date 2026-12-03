# ADR-0520: Scenario registration by a declarative macro and an explicit registry

Status: proposed (provisional, written by T-027)

## Context

Architecture §13 sketches `#[scenario("AT-…", covers = [...])]` as an attribute. An attribute
needs a proc-macro crate, and collecting attributed functions across a crate needs a link-time
registry (`inventory`, `linkme`). Neither is in the dependency set, and the coverage check needs
one list it can read.

## Decision

- `scenario!(NAME, "AT-…", covers = ["…"], |s| { … })` is a `macro_rules!` macro. It expands to a
  `const ScenarioDef` (AT ID, covered requirement IDs, and a non-capturing body as a fn pointer).
- Scenarios are listed by hand in `crates/mom-scenarios/src/suite.rs` in `SCENARIOS`. The coverage
  check reads that list only: a scenario not in it does not count.

## Consequences

- No proc-macro crate and no registry dependency. Nothing in the shipped core or WASM build changes.
- Adding a scenario takes two lines (the macro and the list entry). Forgetting the list entry
  leaves the AT uncovered, and the coverage test fails.
- A later attribute macro can expand to the same `ScenarioDef`, so scenario bodies would not change.
