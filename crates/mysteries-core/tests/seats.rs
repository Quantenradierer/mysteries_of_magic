//! T-008a acceptance: seats are controller slots, wizards are the in-game entities, and a
//! wizard's `rule_profile` is fixed in the setup window and never changed by any command.

use mysteries_core::state::{RuleProfile, SeatController};
use mysteries_core::{Command, CommandEnvelope, GameState, Reject};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::rng::Rng;

fn env(seq: u64, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq,
        seat: SeatId(0),
        turn: 1,
        client_ref: None,
        cmd,
    }
}

fn set_seat(seat: u32, controller: SeatController) -> Command {
    Command::SetSeat {
        seat: SeatId(seat),
        controller,
    }
}

fn create_wizard(seat: u32) -> Command {
    Command::CreateWizard { seat: SeatId(seat) }
}

fn ai() -> SeatController {
    SeatController::AiProfile {
        profile: "test:ai/balanced".into(),
    }
}

/// Seat 0 is a local human, seat 1 an AI, seat 2 a remote human.
fn table_setup() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&set_seat(0, SeatController::LocalHuman)).unwrap();
    s.apply(&set_seat(1, ai())).unwrap();
    s.apply(&set_seat(2, SeatController::RemoteHuman)).unwrap();
    s
}

fn rule_profile_of(s: &GameState, id: u32) -> Option<RuleProfile> {
    s.wizards.get(&WizardId(id)).map(|w| w.rule_profile)
}

#[test]
fn setup_commands_are_rejected_after_turn_one_and_change_nothing() {
    let mut s = table_setup();
    s.apply(&create_wizard(0)).unwrap();
    s.apply(&Command::EndTurn).unwrap();
    assert_eq!(s.meta().turn, 2);

    let before = s.hash();
    assert_eq!(
        s.apply(&set_seat(2, ai())).map(|_| ()),
        Err(Reject::NotSetupWindow)
    );
    assert_eq!(
        s.apply(&create_wizard(2)).map(|_| ()),
        Err(Reject::NotSetupWindow)
    );
    assert_eq!(s.hash(), before);
    assert_eq!(
        s.seats.get(&SeatId(2)).map(|seat| seat.controller.clone()),
        Some(SeatController::RemoteHuman)
    );
}

#[test]
fn create_wizard_derives_rule_profile_from_the_seat_at_setup() {
    let mut s = table_setup();
    s.apply(&create_wizard(0)).unwrap();
    s.apply(&create_wizard(1)).unwrap();
    s.apply(&create_wizard(2)).unwrap();
    assert_eq!(rule_profile_of(&s, 1), Some(RuleProfile::Human));
    assert_eq!(rule_profile_of(&s, 2), Some(RuleProfile::Ai));
    assert_eq!(rule_profile_of(&s, 3), Some(RuleProfile::Human));
    let linked: Vec<SeatId> = s.wizards.iter().map(|(_, w)| w.seat).collect();
    assert_eq!(linked, vec![SeatId(0), SeatId(1), SeatId(2)]);
}

#[test]
fn create_wizard_refuses_unknown_empty_and_second_wizard_seats() {
    let mut s = table_setup();
    s.apply(&set_seat(3, SeatController::Empty)).unwrap();
    assert_eq!(
        s.apply(&create_wizard(9)).map(|_| ()),
        Err(Reject::UnknownSeat(9))
    );
    assert_eq!(
        s.apply(&create_wizard(3)).map(|_| ()),
        Err(Reject::SeatEmpty(3))
    );
    s.apply(&create_wizard(0)).unwrap();
    assert_eq!(
        s.apply(&create_wizard(0)).map(|_| ()),
        Err(Reject::SeatHasWizard(0))
    );
}

#[test]
fn set_seat_cannot_change_the_controller_of_a_seat_with_a_wizard() {
    // Otherwise a wizard's rule_profile would disagree with its seat from setup on.
    let mut s = table_setup();
    s.apply(&create_wizard(1)).unwrap();
    let before = s.hash();
    assert_eq!(
        s.apply(&set_seat(1, SeatController::LocalHuman))
            .map(|_| ()),
        Err(Reject::SeatHasWizard(1))
    );
    assert_eq!(s.hash(), before);
    assert_eq!(rule_profile_of(&s, 1), Some(RuleProfile::Ai));
}

#[test]
fn no_command_changes_a_wizards_rule_profile_or_seat_link() {
    let mut s = table_setup();
    s.apply(&create_wizard(0)).unwrap();
    s.apply(&create_wizard(1)).unwrap();
    let wizards_at_start = s.wizards.clone();

    // Every later command is a command the core accepts or refuses; none of them touches a
    // wizard row, whatever the seat controllers and the turn are.
    let mut rng = Rng::from_seed(0xfeed);
    for seq in 0..3000 {
        let cmd = match rng.below(5) {
            0 => set_seat(rng.below(4), SeatController::RemoteHuman),
            1 => set_seat(rng.below(4), ai()),
            2 => create_wizard(rng.below(4)),
            3 => Command::Roll { sides: 6 },
            _ => Command::EndTurn,
        };
        let _ = s.apply_envelope(&env(seq, cmd));
    }
    assert!(s.meta().turn > 1, "the run reached later turns");
    for (id, wizard) in wizards_at_start.iter() {
        let now = s.wizards.get(id).unwrap();
        assert_eq!(now.rule_profile, wizard.rule_profile);
        assert_eq!(now.seat, wizard.seat);
    }
}

#[test]
fn setup_events_carry_public_visibility() {
    let mut s = GameState::new(7, 60, 40);
    let seat = s.apply(&set_seat(0, SeatController::LocalHuman)).unwrap();
    let wizard = s.apply(&create_wizard(0)).unwrap();
    for out in [seat, wizard] {
        assert_eq!(out.events.len(), 1);
        assert_eq!(out.events[0].vis, mysteries_core::Visibility::All);
    }
}
