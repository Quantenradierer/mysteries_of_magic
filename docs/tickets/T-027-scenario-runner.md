# T-027: mom-scenarios: scenario runner and AT coverage report
Status: done
Epic: Core foundations
Depends on: T-022, T-021
Architecture: §13 Testing
Requirements: —
Tests: framework for all AT-xxx

## Goal
Acceptance tests become Rust scenario tests with a builder API, tagged with the requirement and AT IDs they cover.

## Scope
- New crate `crates/mom-scenarios` (`CLAUDE.md`).
- `scenario!` registration macro (ADR-0520) and a `Scenario` builder over a real `SessionHost`: hotseat world with seats and wizards, test content, commands, refusals that change nothing, `ready` and `end_of_turn`, event and state assertions, replay check.
- Coverage report: lists every AT ID in `docs/spec/09-acceptance-tests.md` with its scenario, or its entry in `crates/mom-scenarios/excluded.toml` (reason required, ADR-0521). CI fails on an AT with neither.
- Seed `excluded.toml` from the coverage note in `docs/tickets/README.md`; every other not-yet-built AT is listed under `[pending]` with its ticket.

## Out of scope
- Stat assertions, explain checks and seeded statistical loops: T-027a.
- The `#[scenario]` attribute form (ADR-0520 uses the macro).
- JSON/YAML data scenarios for modders (T-119).

## Acceptance criteria
- [x] One example scenario using test content passes.
- [x] Removing a scenario without adding an exclusion fails the coverage check.
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Tickets turn `pending` entries into real scenarios as they land.

Split (docs/tickets/README.md, Size and splitting): the stat, explain and seeded-loop parts went to T-027a. Found along the way: an empty turn pipeline does not replay across an end of turn, so the example uses the test content pipeline (T-023c).
