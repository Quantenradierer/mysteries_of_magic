//! T-027a acceptance: stat assertions with explanation checks, and the debug setup helpers.

use mysteries_core::debug::DebugOp;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::SeatId;

const AT: &str = "AT-TEST-0";

#[test]
fn a_stat_scenario_on_test_content_checks_value_and_explanation() {
    let mut s = Scenario::new(AT);
    s.with_test_content();
    let q = s.starting_capital_query();
    s.expect_stat(&q)
        .eq(3)
        .explain_includes("test:mod/starting-capital");
}

#[test]
#[should_panic(expected = "stat check failed: value 3, expected 4")]
fn a_wrong_stat_value_names_both_numbers() {
    let mut s = Scenario::new(AT);
    s.with_test_content();
    let q = s.starting_capital_query();
    s.expect_stat(&q).eq(4);
}

#[test]
#[should_panic(expected = "explanation has no step labelled 'test:mod/nothing'")]
fn a_missing_explanation_fragment_fails() {
    let mut s = Scenario::new(AT);
    s.with_test_content();
    let q = s.starting_capital_query();
    s.expect_stat(&q).explain_includes("test:mod/nothing");
}

#[test]
fn debug_helpers_set_up_gold_units_and_rng_streams() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 2);
    // Seat 0's wizard: IDs are allocated from 1, so look the wizard up by seat.
    let wizard = *s
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .expect("seat 0 has a wizard")
        .0;
    let gold = |s: &Scenario| s.state().wizards.get(&wizard).expect("wizard").gold;
    let before = gold(&s);
    s.give_gold(0, wizard.0, 25);
    assert_eq!(gold(&s), before + 25);
    let units = s.state().units.len();
    s.add_unit(0, 5, 6);
    assert_eq!(s.state().units.len(), units + 1);
    s.set_rng_stream(0, "combat", 1, 99);
    s.expect_identical_replay();
}

#[test]
fn debug_ops_pass_through_the_command_log() {
    let mut s = Scenario::new(AT);
    s.hotseat(7, 1);
    let before = s.hashes().len();
    let msg = s.debug(0, DebugOp::AddUnit { x: 1, y: 1 });
    assert!(!msg.events.is_empty());
    assert_eq!(s.hashes().len(), before + 1);
}
