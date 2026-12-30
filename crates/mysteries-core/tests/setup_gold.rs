//! T-056 acceptance (AT-SET-03 engine part): a wizard's starting gold is a setup command. It is set
//! in the setup window only, to a value that is not negative, and a refused command changes nothing.

use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState, Reject};
use mysteries_std::ids::{SeatId, WizardId};

fn set_up_one_wizard() -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let wizard = s.wizards.iter().next().expect("a wizard").0 .0;
    (s, wizard)
}

fn gold(s: &GameState, wizard: u32) -> Option<i64> {
    s.wizards.get(&WizardId(wizard)).map(|w| w.gold)
}

#[test]
fn starting_gold_is_set_in_the_setup_window() {
    let (mut s, wizard) = set_up_one_wizard();
    assert_eq!(gold(&s, wizard), Some(0), "a new wizard has no gold");
    s.apply(&Command::SetStartingGold { wizard, gold: 125 })
        .unwrap();
    assert_eq!(gold(&s, wizard), Some(125));
}

#[test]
fn starting_gold_is_refused_after_turn_one_and_changes_nothing() {
    let (mut s, wizard) = set_up_one_wizard();
    s.apply(&Command::SetStartingGold { wizard, gold: 50 })
        .unwrap();
    s.apply(&Command::EndTurn).unwrap();
    let before = s.hash();
    assert_eq!(
        s.apply(&Command::SetStartingGold { wizard, gold: 999 })
            .map(|_| ()),
        Err(Reject::NotSetupWindow)
    );
    assert_eq!(s.hash(), before);
    assert_eq!(gold(&s, wizard), Some(50));
}

#[test]
fn starting_gold_for_an_unknown_wizard_is_refused() {
    let (mut s, _) = set_up_one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply(&Command::SetStartingGold {
            wizard: 404,
            gold: 10
        })
        .map(|_| ()),
        Err(Reject::UnknownWizard(404))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn negative_starting_gold_is_refused_and_changes_nothing() {
    let (mut s, wizard) = set_up_one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply(&Command::SetStartingGold { wizard, gold: -1 })
            .map(|_| ()),
        Err(Reject::NegativeGold(-1))
    );
    assert_eq!(s.hash(), before);
}
