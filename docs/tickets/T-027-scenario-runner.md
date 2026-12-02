# T-027: mom-scenarios: scenario runner and AT coverage report
Status: ready
Epic: Core foundations
Depends on: T-022, T-021
Architecture: §13 Testing
Requirements: —
Tests: framework for all AT-xxx

## Goal
Acceptance tests become Rust scenario tests with a builder API, tagged with the requirement and AT IDs they cover.

## Scope
- New crate `crates/mom-scenarios` (`CLAUDE.md`).
- `#[scenario("AT-…", covers = [...])]` attribute (or a registration macro) and a `Scenario` builder: world spec, wizards, debug setup commands, commands, `expect_stat(..).eq(..).explain_includes(..)`, event and state assertions; seeded loops for statistical tests.
- Coverage report: lists every AT ID in `docs/spec/09-acceptance-tests.md` with its scenario, or its entry in `crates/mom-scenarios/excluded.toml` (reason required). CI fails on an AT with neither.
- Seed `excluded.toml` from the coverage note in `docs/tickets/README.md`; every other not-yet-built AT is listed as `pending = "T-NNN"`.

## Out of scope
- JSON/YAML data scenarios for modders (T-119).

## Acceptance criteria
- [ ] One example scenario using test content passes.
- [ ] Removing a scenario without adding an exclusion fails the coverage check.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Tickets turn `pending` entries into real scenarios as they land.
