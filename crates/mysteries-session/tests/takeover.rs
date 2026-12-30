//! T-052a acceptance (LP-12, AT-MP-07 at the host): a seat taken over is passive, so the turn
//! goes on without it; its wizard keeps its rule profile; reclaiming the seat gives it back for
//! the turns after, and only a seat that was taken over can be reclaimed.

use crate::common::{controllers, fresh_state, seat};
use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_session::{ControllerKind, Input, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

fn two_humans() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> =
        controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

fn profiles(host: &SessionHost) -> Vec<String> {
    host.state()
        .wizards
        .iter()
        .map(|(_, w)| format!("{:?}", w.rule_profile))
        .collect()
}

#[test]
fn a_taken_over_seat_is_skipped_and_the_turn_ends_without_it() {
    let mut host = two_humans();
    let before = profiles(&host);
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(host.active_seat(), Some(seat(1)));

    let msgs = host.take_over(seat(1)).unwrap();
    assert_eq!(msgs.len(), 1, "a timeout entry for the seat");
    assert_eq!(host.log().last().unwrap().input, Input::Timeout);
    assert!(
        host.end_of_turn_due(),
        "the last acting seat's turn is over"
    );
    assert_eq!(profiles(&host), before, "rule_profile never changes");
    assert_eq!(
        host.controllers()[&seat(1)],
        ControllerKind::Passive,
        "the seat is passive while taken over"
    );
}

#[test]
fn taking_over_the_active_seat_passes_its_turn_on() {
    let mut host = two_humans();
    assert_eq!(host.active_seat(), Some(seat(0)));
    host.take_over(seat(0)).unwrap();
    assert_eq!(host.active_seat(), Some(seat(1)));
}

#[test]
fn a_reclaimed_seat_acts_again_from_the_next_turn() {
    let mut host = two_humans();
    host.take_over(seat(1)).unwrap();
    host.turn_ready(seat(0)).unwrap();
    host.run_end_of_turn().unwrap();
    assert_eq!(
        host.active_seat(),
        Some(seat(0)),
        "the next turn starts with seat 0"
    );

    host.reclaim(seat(1)).unwrap();
    assert_eq!(host.controllers()[&seat(1)], ControllerKind::Remote);
    // Turn 2 still has only seat 0 acting: the reclaim applies from the next turn on.
    host.turn_ready(seat(0)).unwrap();
    host.run_end_of_turn().unwrap();
    assert_eq!(
        host.active_seat(),
        Some(seat(0)),
        "turn 3 begins with seat 0"
    );
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.active_seat(),
        Some(seat(1)),
        "the reclaimed seat takes its turn"
    );
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());
}

#[test]
fn only_a_taken_over_seat_can_be_reclaimed() {
    let mut host = two_humans();
    assert_eq!(host.reclaim(seat(1)), Err(SessionError::NotTakenOver(1)));
    assert_eq!(host.controllers()[&seat(1)], ControllerKind::Remote);
}

#[test]
fn a_passive_seat_cannot_be_taken_over_again() {
    let mut host = two_humans();
    host.take_over(seat(1)).unwrap();
    assert_eq!(host.take_over(seat(1)), Err(SessionError::NotHuman(1)));
}

#[test]
fn reclaiming_the_only_human_seat_reopens_the_turn_window() {
    let kinds: BTreeMap<SeatId, ControllerKind> =
        controllers(&[(0, ControllerKind::Remote), (1, ControllerKind::Ai)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    host.submit(
        seat(0),
        Command::SetSeat {
            seat: seat(0),
            controller: SeatController::RemoteHuman,
        },
    )
    .unwrap();
    host.submit(
        seat(1),
        Command::SetSeat {
            seat: seat(1),
            controller: SeatController::AiProfile {
                profile: String::new(),
            },
        },
    )
    .unwrap();
    host.submit(seat(0), Command::CreateWizard { seat: seat(0) })
        .unwrap();
    host.submit(seat(1), Command::CreateWizard { seat: seat(1) })
        .unwrap();
    assert_eq!(host.active_seat(), Some(seat(0)));

    host.take_over(seat(0)).unwrap();
    assert!(host.end_of_turn_due());
    host.run_end_of_turn().unwrap();
    assert_eq!(host.active_seat(), None);
    assert!(host.end_of_turn_due());

    host.reclaim(seat(0)).unwrap();
    assert_eq!(host.controllers()[&seat(0)], ControllerKind::Remote);
    assert_eq!(host.active_seat(), Some(seat(0)));
    assert_eq!(host.awaiting_seats(), vec![seat(0)]);
    assert!(!host.end_of_turn_due());
    host.turn_ready(seat(0)).unwrap();
    assert!(host.end_of_turn_due());
}

/// The server times combat turns only when another person waits (two or more seats people play).
#[test]
fn a_seat_the_ai_holds_for_an_absent_player_still_counts_as_human() {
    let lone = SessionHost::sequential(
        fresh_state(),
        controllers(&[(0, ControllerKind::Remote), (1, ControllerKind::Ai)]),
    );
    assert_eq!(lone.human_seat_count(), 1);

    let mut host = two_humans();
    assert_eq!(host.human_seat_count(), 2);
    host.take_over(seat(1)).expect("take over");
    assert_eq!(host.human_seat_count(), 2);
}
