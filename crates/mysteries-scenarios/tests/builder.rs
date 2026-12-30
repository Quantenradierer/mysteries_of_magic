//! T-027 acceptance: the scenario builder drives a real session host and checks its results.

use mysteries_core::Command;
use mysteries_scenarios::Scenario;

const AT: &str = "AT-TEST-0";

#[test]
fn a_refused_command_changes_nothing() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 2);
    s.expect_refused(
        0,
        Command::Move {
            unit: 99,
            dx: 1,
            dy: 0,
        },
    );
}

#[test]
#[should_panic(expected = "was accepted")]
fn expect_refused_fails_on_an_accepted_command() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 2);
    s.expect_refused(0, Command::Spawn { x: 3, y: 3 });
}

#[test]
fn a_replay_of_the_log_reproduces_every_hash() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 2);
    s.submit(0, Command::Spawn { x: 3, y: 3 });
    s.submit(0, Command::Roll { sides: 6 });
    s.expect_identical_replay();
    assert_eq!(s.hashes().len(), 6, "4 setup commands, then 2 inputs");
}

#[test]
#[should_panic(expected = "state check failed: units exist")]
fn a_failed_state_check_names_the_check() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 2);
    s.expect_state("units exist", |st| !st.units.is_empty());
}

#[test]
fn the_test_content_mod_loads_into_the_scenario() {
    let mut s = Scenario::new(AT);
    s.with_test_content().hotseat(7, 2);
    assert!(s
        .content()
        .names()
        .iter()
        .any(|n| n == "test:unit/spearman"));
}
