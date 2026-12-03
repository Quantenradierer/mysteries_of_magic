# mom-scenarios

AT-xxx scenario runner and coverage check (architecture §13). std and test-only: nothing here is
linked into `mom-core`, `mom-session` or `mom-wasm`, so the WASM build never sees it.

- Scenarios are `scenario!` registrations in `src/suite.rs`, listed in `SCENARIOS` (ADR-0520). A scenario that is not listed does not count for coverage.
- Bodies drive a real `SessionHost` through `Scenario`: `hotseat`, `submit`, `expect_refused`, `ready`, `end_of_turn`, `expect_event`, `expect_state`, `expect_identical_replay`. Checks panic with the AT ID.
- Call `with_test_content()` before `hotseat()`: the turn pipeline then comes from `data/test-content`. The session's empty default pipeline does not replay across an end of turn (see T-023c).
- `excluded.toml` lists every AT with no scenario: `[excluded]` with a reason, `[pending]` by ticket (ADR-0521). Remove a `[pending]` entry in the same change that adds its scenario.
- `cargo run -p mom-scenarios --example coverage` prints the table and exits non-zero on failure. `cargo test -p mom-scenarios` runs the same check.
- Statistical loops, stat assertions and explain checks are not here yet (T-027a).
