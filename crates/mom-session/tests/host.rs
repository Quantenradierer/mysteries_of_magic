//! T-022 acceptance: the session host admits commands by turn, authenticates seats to wizards,
//! logs every accepted input with its hash, and a log replays to the same hashes.

use std::collections::BTreeMap;

use mom_core::debug::DebugOp;
use mom_core::state::SeatController;
use mom_core::{Command, EventKind, GameState, Reject};
use mom_session::{ControllerKind, Input, ReplayError, SessionError, SessionHost};
use mom_std::ids::SeatId;

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn controllers(kinds: &[(u32, ControllerKind)]) -> BTreeMap<SeatId, ControllerKind> {
    kinds.iter().map(|(s, k)| (seat(*s), *k)).collect()
}

fn fresh_state() -> GameState {
    GameState::new_debug(7, 60, 40)
}

/// Seats 0 and 1 are humans; both are set up with a wizard through the host itself.
fn two_humans() -> SessionHost {
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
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

fn spawn(x: u16) -> Command {
    Command::Spawn { x, y: 0 }
}

#[test]
fn a_command_from_a_seat_whose_turn_it_is_not_is_rejected_not_your_turn() {
    let mut host = two_humans();
    assert_eq!(host.active_seat(), Some(seat(0)));
    let hash = host.state().hash();
    let logged = host.log().len();

    assert_eq!(
        host.submit(seat(1), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.state().hash(),
        hash,
        "a refused command changes nothing"
    );
    assert_eq!(host.log().len(), logged, "and is not logged");

    host.submit(seat(0), spawn(1)).unwrap();
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.submit(seat(0), spawn(2)).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "seat 0 has finished its turn"
    );
    host.submit(seat(1), spawn(2)).unwrap();
}

#[test]
fn passive_ai_and_empty_seats_never_act_and_passive_never_blocks() {
    let kinds = controllers(&[
        (0, ControllerKind::Local),
        (1, ControllerKind::Passive),
        (2, ControllerKind::Ai),
        (3, ControllerKind::Empty),
        (4, ControllerKind::Local),
    ]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    for s in [0, 1, 2, 4] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    assert_eq!(host.active_seat(), Some(seat(0)));

    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.active_seat(),
        Some(seat(4)),
        "the passive seat is skipped"
    );
    assert_eq!(
        host.submit(seat(1), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.submit(seat(2), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.submit(seat(3), spawn(1)).map(|_| ()),
        Err(SessionError::SeatEmpty(3))
    );

    host.turn_ready(seat(4)).unwrap();
    assert_eq!(host.active_seat(), None);
    assert!(host.end_of_turn_due(), "every acting seat is ready");
    assert_eq!(host.scheduler_id(), "classic.sequential");
}

#[test]
fn an_unknown_seat_is_rejected() {
    let mut host = two_humans();
    assert_eq!(
        host.submit(seat(9), spawn(1)).map(|_| ()),
        Err(SessionError::UnknownSeat(9))
    );
}

#[test]
fn a_seat_without_a_wizard_cannot_play() {
    let kinds = controllers(&[(0, ControllerKind::Local)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    assert_eq!(
        host.submit(seat(0), spawn(1)).map(|_| ()),
        Err(SessionError::NoWizard(0))
    );
}

#[test]
fn a_core_rejection_is_reported_and_neither_changes_state_nor_takes_a_seq() {
    let mut host = two_humans();
    let logged = host.log().len();
    let hash = host.state().hash();
    assert_eq!(
        host.submit(
            seat(0),
            Command::Move {
                unit: 99,
                dx: 1,
                dy: 0
            }
        )
        .map(|_| ()),
        Err(SessionError::Core(Reject::UnknownUnit(99)))
    );
    assert_eq!(host.state().hash(), hash);
    assert_eq!(host.log().len(), logged);

    let msg = host.submit(seat(0), spawn(1)).unwrap();
    assert_eq!(msg.seq, host.log().last().unwrap().seq);
    assert_eq!(msg.seq, (logged as u64), "seq counts accepted inputs only");
}

#[test]
fn a_host_message_carries_events_patch_and_hash_of_the_command() {
    let mut host = two_humans();
    let before = host.state().clone();
    let msg = host.submit(seat(0), Command::Roll { sides: 6 }).unwrap();
    assert!(msg
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::Rolled { sides: 6, .. })));
    assert_eq!(msg.hash, host.state().hash());
    let mut rebuilt = before;
    msg.patch.apply(&mut rebuilt);
    assert_eq!(
        rebuilt.hash(),
        msg.hash,
        "the patch takes the old state to the new one"
    );
}

#[test]
fn a_decide_from_another_seat_is_admitted_but_the_core_checks_the_owner() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.submit(
        seat(1),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 1 },
        },
    )
    .unwrap();
    let id = host
        .state()
        .decisions
        .iter()
        .next()
        .map(|(id, _)| id.0)
        .expect("the probe is open");
    assert_eq!(
        host.submit(
            seat(0),
            Command::Decide {
                decision: id,
                option: "a".into(),
            }
        )
        .map(|_| ()),
        Err(SessionError::Core(Reject::NotYourDecision(id)))
    );
    host.submit(
        seat(1),
        Command::Decide {
            decision: id,
            option: "a".into(),
        },
    )
    .unwrap();
}

#[test]
fn timeout_answers_open_decisions_with_their_defaults_then_readies_the_seat() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.submit(
        seat(1),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 1 },
        },
    )
    .unwrap();
    let counter = host.state().meta().counter;
    let msgs = host.timeout(seat(1)).unwrap();
    assert!(!msgs.is_empty());
    assert!(
        host.state().decisions.is_empty(),
        "the decision was answered"
    );
    assert_eq!(
        host.state().meta().counter,
        counter + 10,
        "the default is option b"
    );
    assert_eq!(host.active_seat(), None);
    assert!(host.end_of_turn_due());
    assert!(matches!(host.log().last().unwrap().input, Input::Timeout));
}

#[test]
fn replaying_the_log_on_a_fresh_host_gives_the_same_hash_after_every_command() {
    let kinds = || controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    host.submit(seat(0), Command::Roll { sides: 20 }).unwrap();
    host.turn_ready(seat(0)).unwrap();
    host.submit(
        seat(1),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 1 },
        },
    )
    .unwrap();
    host.timeout(seat(1)).unwrap();

    let log = host.log().to_vec();
    assert!(log.iter().any(|e| matches!(e.input, Input::Timeout)));
    // The setup goes through the same log, so a fresh host starts from the untouched state.
    let replayed = SessionHost::replay(fresh_state(), kinds(), &log).expect("the log replays");
    assert_eq!(replayed.log(), log.as_slice());
    assert_eq!(replayed.state().hash(), host.state().hash());
    for (got, want) in replayed.log().iter().zip(log.iter()) {
        assert_eq!(got.hash, want.hash);
    }
}

#[test]
fn a_tampered_log_does_not_replay() {
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    let mut log = host.log().to_vec();
    let last = log.len() - 1;
    log[last].hash ^= 1;
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    assert_eq!(
        SessionHost::replay(fresh_state(), kinds, &log).map(|_| ()),
        Err(ReplayError::Diverged { index: last })
    );
}

#[test]
fn a_log_entry_for_an_unknown_seat_is_refused_on_replay() {
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    let mut log = host.log().to_vec();
    log[2].seat = seat(9);
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    assert_eq!(
        SessionHost::replay(fresh_state(), kinds, &log).map(|_| ()),
        Err(ReplayError::Rejected {
            index: 2,
            error: SessionError::UnknownSeat(9)
        })
    );
}

#[test]
fn the_seq_and_hash_are_decimal_strings_on_the_wire() {
    let mut host = two_humans();
    let msg = host.submit(seat(0), spawn(1)).unwrap();
    let json = serde_json::to_string(&msg).unwrap();
    assert!(json.contains(&format!("\"seq\":\"{}\"", msg.seq)), "{json}");
    assert!(
        json.contains(&format!("\"hash\":\"{}\"", msg.hash)),
        "{json}"
    );
}
