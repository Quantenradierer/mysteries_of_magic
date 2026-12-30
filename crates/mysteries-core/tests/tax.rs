//! T-065: `WizardSetTax` (ECO-02; design). The command sets the wizard's tax option to a step
//! the ruleset lists, and refuses everything else without changing the state.

use std::collections::BTreeSet;

use crate::common::run;
use mysteries_core::options::{OptionValue, TAX_RATE};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_std::ids::{SeatId, WizardId};

/// Seat 0 with wizard 1 and steps 0 to 6 (half gold) in the ruleset.
fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        tax_steps: (0..=6).collect::<BTreeSet<i64>>(),
        ..Ruleset::default()
    };
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn set_tax(wizard: u32, half_gold: i64) -> Command {
    Command::WizardSetTax { wizard, half_gold }
}

#[test]
fn a_listed_step_sets_the_wizards_tax_option_and_logs_it() {
    let mut s = game();
    let out = run(&mut s, 0, set_tax(1, 3)).expect("step 3 is listed");
    let wizard = s.wizards.get(&WizardId(1)).expect("wizard 1");
    assert_eq!(wizard.options.get(TAX_RATE), Some(&OptionValue::Int(3)));
    assert!(out.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::OptionSet { wizard: 1, option, value: OptionValue::Int(3) }
            if option == TAX_RATE
    )));
}

#[test]
fn an_unlisted_step_is_refused_and_changes_nothing() {
    let mut s = game();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, set_tax(1, 7)).unwrap_err(),
        Reject::UnknownTaxStep(7)
    );
    assert_eq!(
        s.hash(),
        before,
        "a rejected command leaves the hash unchanged"
    );
}

#[test]
fn an_empty_ruleset_lists_no_step() {
    let mut s = game();
    *s.ruleset_mut() = Ruleset::default();
    assert_eq!(
        run(&mut s, 0, set_tax(1, 2)).unwrap_err(),
        Reject::UnknownTaxStep(2)
    );
}

#[test]
fn only_the_wizards_own_seat_may_set_its_tax() {
    let mut s = game();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 1, set_tax(1, 2)).unwrap_err(),
        Reject::NotYourWizard(1)
    );
    assert_eq!(s.hash(), before);
}
