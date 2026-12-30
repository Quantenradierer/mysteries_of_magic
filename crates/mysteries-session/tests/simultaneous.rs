//! T-049 acceptance (LP-10): on `mp.simultaneous` every acting seat acts at once, commands are
//! applied in arrival order, a seat that has ended its turn sends nothing more, and the turn ends
//! when every acting seat is ready or timed out.

use crate::common::{fresh_state, seat, spawn};
use std::collections::BTreeMap;

use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::{ControllerKind, SessionError, SessionHost, SIMULTANEOUS_ID};
use mysteries_std::ids::{SeatId, UnitId};

/// Seats 0 and 1 are humans on a simultaneous host, each with a wizard set up through the host.
fn two_humans() -> SessionHost {
    humans_on(fresh_state())
}

/// The same two humans on `state`, a game with the walking profile priced (T-050).
fn humans_on(state: GameState) -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::simultaneous(state, kinds);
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

#[test]
fn every_seat_acts_in_the_same_turn_and_commands_keep_arrival_order() {
    let mut host = two_humans();
    assert_eq!(host.scheduler_id(), SIMULTANEOUS_ID);
    assert_eq!(host.active_seat(), None, "no seat holds the turn alone");

    let first = host.submit(seat(1), spawn(1)).unwrap();
    let second = host.submit(seat(0), spawn(2)).unwrap();
    assert!(first.seq < second.seq, "applied in arrival order");
    assert!(!host.end_of_turn_due(), "no seat is ready yet");
}

#[test]
fn a_ready_seat_sends_nothing_more_and_the_turn_ends_when_all_are_ready() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.submit(seat(0), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "seat 0 has ended its turn"
    );
    assert_eq!(
        host.turn_ready(seat(0)).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "and cannot end it twice"
    );
    assert!(!host.end_of_turn_due(), "seat 1 is still acting");

    host.submit(seat(1), spawn(2)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());
}

#[test]
fn a_timeout_readies_the_seat_and_closes_the_round() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(host.awaiting_seats(), vec![seat(1)]);

    host.timeout(seat(1)).unwrap();
    assert!(host.awaiting_seats().is_empty());
    assert!(host.end_of_turn_due());
    assert_eq!(
        host.turn_ready(seat(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
}

/// Two seats on a 60 × 40 map with plain walking at 1 MP a step (half points: 2) and 2 MP a turn.
fn walking_game() -> GameState {
    let mut s = fresh_state();
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    let mut costs = CostTable::default();
    costs.set(mysteries_core::units::WALKING, 0, 2);
    *s.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        ..Default::default()
    };
    s
}

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

fn unit_at(host: &SessionHost, unit: u32) -> (u16, u16) {
    let row = host.state().units.get(&UnitId(unit)).unwrap();
    (row.x, row.y)
}

fn spawn_for(host: &mut SessionHost, seat_no: u32, x: u16, y: u16) -> u32 {
    let msg = host.submit(seat(seat_no), Command::Spawn { x, y }).unwrap();
    match msg.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

/// AT-MP-05 (LP-10): two stacks plan paths to the same empty tile in one simultaneous turn. The
/// first arrival occupies it; the other stops on the tile before, and no battle starts.
#[test]
fn at_mp_05_first_arrival_holds_the_tile_and_no_battle_starts() {
    let mut host = humans_on(walking_game());
    let a = spawn_for(&mut host, 0, 4, 5);
    let b = spawn_for(&mut host, 1, 8, 5);

    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let late = host
        .submit(
            seat(1),
            Command::UnitMove {
                units: vec![b],
                path: vec![tile(8, 5), tile(7, 5), tile(6, 5)],
            },
        )
        .unwrap();

    assert!(
        late.events
            .iter()
            .any(|e| e.kind == EventKind::MoveInterrupted { x: 6, y: 5 }),
        "the late stack reports the interrupted move"
    );
    assert!(
        !late
            .events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
        "no battle by race"
    );
    assert_eq!(unit_at(&host, a), (6, 5));
    assert_eq!(unit_at(&host, b), (7, 5));
    assert!(host.state().battles.is_empty());
}

/// A stack already next to the held tile cannot move at all: the move is refused, nothing changes.
#[test]
fn a_stack_already_beside_the_held_tile_is_refused_and_nothing_is_logged() {
    let mut host = humans_on(walking_game());
    let a = spawn_for(&mut host, 0, 4, 5);
    let b = spawn_for(&mut host, 1, 7, 5);
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let logged = host.log().len();
    let before = unit_at(&host, b);

    let err = host
        .submit(
            seat(1),
            Command::UnitMove {
                units: vec![b],
                path: vec![tile(7, 5), tile(6, 5)],
            },
        )
        .unwrap_err();
    assert!(matches!(err, SessionError::Core(_)));
    assert_eq!(host.log().len(), logged);
    assert_eq!(unit_at(&host, b), before);
}
