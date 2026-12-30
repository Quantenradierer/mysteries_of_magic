//! T-050a acceptance (LP-10, architecture §7, `mp.simultaneous-until-contact`): the turn runs
//! simultaneously until two wizards' movement ranges overlap; from then on that pair alternates
//! (one accepted command each, in turn) until one of them ends its turn. Other pairs stay
//! simultaneous.

use std::collections::BTreeMap;

use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::pipeline::TurnPipeline;
use mysteries_session::{
    ControllerKind, SessionError, SessionHost, UntilContactScheduler, UNTIL_CONTACT_ID,
};
use mysteries_std::ids::{SeatId, UnitId};

use crate::common::{fresh_state, seat};

/// Walking costs 1 MP a step, 2 MP a turn: a stack reaches about two tiles from where it stands.
fn walking_game(seats: u8) -> GameState {
    let mut s = fresh_state();
    s.map = MapState::with_seats(s.map.planes.clone(), seats).unwrap();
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

/// `seats` humans on an until-contact host, each with a wizard set up through the host.
fn humans(state: GameState, seats: u8) -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = (0..u32::from(seats))
        .map(|s| {
            let kind = if s == 0 {
                ControllerKind::Local
            } else {
                ControllerKind::Remote
            };
            (seat(s), kind)
        })
        .collect();
    let mut host = SessionHost::simultaneous_until_contact(state, kinds);
    for s in 0..u32::from(seats) {
        let controller = if s == 0 {
            SeatController::LocalHuman
        } else {
            SeatController::RemoteHuman
        };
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

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

fn spawn_for(host: &mut SessionHost, seat_no: u32, x: u16, y: u16) -> u32 {
    let msg = host.submit(seat(seat_no), Command::Spawn { x, y }).unwrap();
    match msg.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

fn unit_at(host: &SessionHost, unit: u32) -> (u16, u16) {
    let row = host.state().units.get(&UnitId(unit)).unwrap();
    (row.x, row.y)
}

#[test]
fn the_host_runs_the_until_contact_order() {
    let host = humans(walking_game(2), 2);
    assert_eq!(host.scheduler_id(), UNTIL_CONTACT_ID);
    assert_eq!(host.active_seat(), None, "no seat holds the turn alone");
}

#[test]
fn stacks_far_apart_never_meet_and_both_seats_act_freely() {
    let mut host = humans(walking_game(2), 2);
    let a = spawn_for(&mut host, 0, 4, 5);
    spawn_for(&mut host, 1, 50, 5);

    // Seat 0 may send two commands in a row: no overlap, so no alternation.
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(3, 5)],
        },
    )
    .unwrap();
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(2, 5)],
        },
    )
    .unwrap();
    assert_eq!(unit_at(&host, a), (2, 5));
}

#[test]
fn once_ranges_overlap_the_pair_alternates_and_the_others_do_not() {
    let mut host = humans(walking_game(3), 3);
    let a = spawn_for(&mut host, 0, 4, 5);
    let c = spawn_for(&mut host, 2, 50, 5);
    // Seat 1's spawn puts its range on top of seat 0's: the pair is in contact from here on.
    let b = spawn_for(&mut host, 1, 6, 5);

    // Seat 1 spawned last, so seat 0 has the next move in the pair.
    assert_eq!(
        host.submit(
            seat(1),
            Command::UnitMove {
                units: vec![b],
                path: vec![tile(6, 5), tile(7, 5)],
            },
        )
        .map(|_| ()),
        Err(SessionError::NotYourTurn),
        "the pair's move passes to seat 0 first"
    );

    // Seat 2 is not in contact with anyone: it acts freely.
    host.submit(
        seat(2),
        Command::UnitMove {
            units: vec![c],
            path: vec![tile(50, 5), tile(51, 5)],
        },
    )
    .unwrap();

    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(3, 5)],
        },
    )
    .unwrap();
    assert_eq!(
        host.submit(
            seat(0),
            Command::UnitMove {
                units: vec![a],
                path: vec![tile(3, 5), tile(2, 5)],
            },
        )
        .map(|_| ()),
        Err(SessionError::NotYourTurn),
        "seat 0 has spent its move; seat 1 goes next"
    );

    host.submit(
        seat(1),
        Command::UnitMove {
            units: vec![b],
            path: vec![tile(6, 5), tile(7, 5)],
        },
    )
    .unwrap();
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(2, 5)],
        },
    )
    .unwrap();
    assert_eq!(unit_at(&host, a), (2, 5));
}

#[test]
fn a_seat_that_has_ended_its_turn_frees_the_pair() {
    let mut host = humans(walking_game(2), 2);
    let a = spawn_for(&mut host, 0, 4, 5);
    let b = spawn_for(&mut host, 1, 6, 5);
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(3, 5)],
        },
    )
    .unwrap_or_else(|e| panic!("seat 0 moves first in the pair: {e:?}"));

    host.turn_ready(seat(1)).unwrap();
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(2, 5)],
        },
    )
    .expect("seat 1 is ready, so seat 0 is no longer held");
    assert_eq!(unit_at(&host, b), (6, 5));
    assert!(!host.end_of_turn_due(), "seat 0 is still acting");
}

#[test]
fn replaying_the_log_reproduces_the_until_contact_turn() {
    let initial = walking_game(2);
    let mut host = humans(initial.clone(), 2);
    let a = spawn_for(&mut host, 0, 4, 5);
    let b = spawn_for(&mut host, 1, 6, 5);
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(4, 5), tile(3, 5)],
        },
    )
    .unwrap();
    host.submit(
        seat(1),
        Command::UnitMove {
            units: vec![b],
            path: vec![tile(6, 5), tile(7, 5)],
        },
    )
    .unwrap();

    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let replayed = SessionHost::replay_scheduled(
        initial,
        kinds,
        Box::new(UntilContactScheduler::default()),
        TurnPipeline::default(),
        0,
        host.log(),
    )
    .expect("the log replays under the same scheduler");
    assert_eq!(replayed.state().units, host.state().units);
}
