//! T-022a acceptance: a timeout answers the seat's open decisions with their defaults (each logged
//! as `Decide`), logs a `Timeout` entry and readies the seat; a log with a timeout replays.

use crate::common::{controllers, fresh_state, seat};
use std::collections::BTreeMap;

use mysteries_core::debug::DebugOp;
use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_session::{ControllerKind, Input, ReplayError, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

fn two_kinds() -> BTreeMap<SeatId, ControllerKind> {
    controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)])
}

/// Seats 0 and 1 are set up with wizards through the host, as in the T-022 tests.
fn two_humans() -> SessionHost {
    let mut host = SessionHost::sequential(fresh_state(), two_kinds());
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

fn open_probe(host: &mut SessionHost, for_seat: u32, by: u32) {
    host.submit(
        seat(by),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: for_seat },
        },
    )
    .unwrap();
}

#[test]
fn a_timeout_answers_every_open_decision_with_its_default_then_readies_the_seat() {
    let mut host = two_humans();
    open_probe(&mut host, 0, 0);
    open_probe(&mut host, 0, 0);
    let before = host.log().len();

    host.timeout(seat(0)).unwrap();

    let tail: Vec<&Input> = host.log()[before..].iter().map(|e| &e.input).collect();
    assert_eq!(tail.len(), 3, "two decides, then the timeout: {tail:?}");
    for entry in &host.log()[before..before + 2] {
        assert_eq!(entry.seat, seat(0));
        match &entry.input {
            Input::Command {
                cmd: Command::Decide { option, .. },
            } => assert_eq!(option, "b", "the probe's default"),
            other => panic!("expected a logged Decide, got {other:?}"),
        }
    }
    assert_eq!(host.log()[before + 2].input, Input::Timeout);
    assert_eq!(host.log()[before + 2].seat, seat(0));
    assert!(host
        .state()
        .decisions
        .iter()
        .all(|(_, d)| d.seat != seat(0)));
    assert_eq!(host.active_seat(), Some(seat(1)), "seat 0 is ready");
}

#[test]
fn a_timeout_on_a_seat_with_no_decisions_still_readies_it() {
    let mut host = two_humans();
    host.timeout(seat(0)).unwrap();
    assert_eq!(host.log().last().unwrap().input, Input::Timeout);
    assert_eq!(host.active_seat(), Some(seat(1)));
}

#[test]
fn after_a_timeout_next_reports_the_boundary_once_every_acting_seat_is_ready() {
    let mut host = two_humans();
    host.timeout(seat(0)).unwrap();
    assert!(!host.end_of_turn_due(), "seat 1 has not acted yet");
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());
    assert_eq!(host.active_seat(), None);
}

#[test]
fn a_timeout_on_a_seat_whose_turn_is_not_active_still_readies_it() {
    let mut host = two_humans();
    open_probe(&mut host, 1, 0);
    host.timeout(seat(1)).unwrap();
    assert_eq!(host.active_seat(), Some(seat(0)), "seat 0 keeps its turn");
    host.turn_ready(seat(0)).unwrap();
    assert!(host.end_of_turn_due(), "seat 1 was ready from its timeout");
}

#[test]
fn a_timeout_for_an_unknown_or_empty_seat_is_refused_and_changes_nothing() {
    let kinds = controllers(&[(0, ControllerKind::Local), (3, ControllerKind::Empty)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    let hash = host.state().hash();
    assert_eq!(
        host.timeout(seat(9)).map(|_| ()),
        Err(SessionError::UnknownSeat(9))
    );
    assert_eq!(
        host.timeout(seat(3)).map(|_| ()),
        Err(SessionError::SeatEmpty(3))
    );
    assert_eq!(host.state().hash(), hash);
    assert!(host.log().is_empty());
}

#[test]
fn a_log_with_a_timeout_replays_on_a_fresh_host_to_the_same_hashes() {
    let mut host = two_humans();
    open_probe(&mut host, 0, 0);
    host.timeout(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    let log = host.log().to_vec();

    let replayed = SessionHost::replay(fresh_state(), two_kinds(), &log).expect("the log replays");
    assert_eq!(replayed.log(), log.as_slice());
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn a_timeout_entry_with_a_decision_still_open_does_not_replay() {
    let mut host = two_humans();
    open_probe(&mut host, 0, 0);
    host.timeout(seat(0)).unwrap();
    let mut log = host.log().to_vec();
    // Drop the logged Decide entry: the Timeout now finds the decision still open.
    let decide_at = log
        .iter()
        .position(|e| {
            matches!(
                e.input,
                Input::Command {
                    cmd: Command::Decide { .. }
                }
            )
        })
        .unwrap();
    log.remove(decide_at);
    let Err(err) = SessionHost::replay(fresh_state(), two_kinds(), &log) else {
        panic!("the log should not replay")
    };
    assert!(
        matches!(
            err,
            ReplayError::Rejected {
                error: SessionError::OpenDecisions(_),
                ..
            }
        ),
        "{err:?}"
    );
}

#[test]
fn timeout_msgs_emits_contiguous_seq_numbers_with_open_decisions() {
    let mut host = two_humans();
    open_probe(&mut host, 0, 0);
    let expected_first_seq = host.next_seq();
    let msgs = host.timeout_msgs(seat(0)).unwrap();
    assert_eq!(msgs.len(), 2, "one Decide message plus one Timeout message");
    assert_eq!(msgs[0].seq, expected_first_seq);
    assert_eq!(msgs[1].seq, expected_first_seq + 1);
    assert_eq!(host.next_seq(), expected_first_seq + 2);
}
