//! T-051 acceptance (LP-11, AT-MP-06, design): on `mp.simultaneous` with the `pause-involved`
//! policy, a move into an enemy stack starts a battle. The two seats in it pause, and a third
//! human keeps moving. Commands that touch the engaged stacks are refused.

use crate::common::{fresh_state, seat, spawn};
use std::collections::BTreeMap;

use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::{ControllerKind, SessionError, SessionHost, PAUSE_INVOLVED_ID};
use mysteries_std::ids::UnitId;

/// Three humans (seats 0 to 2) on a pause-involved host, each with a wizard.
fn three_humans() -> SessionHost {
    let mut state: GameState = fresh_state();
    state.map = MapState::with_seats(state.map.planes.clone(), 3).unwrap();
    let mut costs = CostTable::default();
    costs.set(mysteries_core::units::WALKING, 0, 2);
    *state.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        battle_width: 21,
        battle_height: 21,
        ..Default::default()
    };
    let kinds: BTreeMap<_, _> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
        (seat(2), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::simultaneous_pause_involved(state, kinds);
    assert_eq!(host.scheduler_id(), PAUSE_INVOLVED_ID);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
        (2, SeatController::RemoteHuman),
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

/// AT-MP-06 (LP-11): human 1 attacks human 2. Both are in the battle; human 3 keeps moving; the
/// commands that touch the engaged stacks are refused.
#[test]
fn at_mp_06_attack_pauses_the_two_involved_and_human_three_keeps_moving() {
    let mut host = three_humans();
    let attacker = spawn_for(&mut host, 0, 4, 5);
    let defender = spawn_for(&mut host, 1, 5, 5);
    let bystander = spawn_for(&mut host, 2, 9, 9);

    let attack = host
        .submit(
            seat(0),
            Command::UnitMove {
                units: vec![attacker],
                path: vec![tile(4, 5), tile(5, 5)],
            },
        )
        .unwrap();
    assert!(
        attack
            .events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
        "a move into an enemy stack starts a battle"
    );
    assert_eq!(
        unit_at(&host, attacker),
        (4, 5),
        "the attack did not move the stack"
    );

    // Human 1 and human 2 are in battle: their overland commands wait.
    assert_eq!(
        host.submit(seat(0), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.turn_ready(seat(1)).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "a paused seat cannot end the turn"
    );

    // Human 3 keeps moving.
    host.submit(
        seat(2),
        Command::UnitMove {
            units: vec![bystander],
            path: vec![tile(9, 9), tile(8, 9)],
        },
    )
    .unwrap();
    assert_eq!(unit_at(&host, bystander), (8, 9));

    // A stack of human 3 cannot step onto the engaged defender: the move is refused, and nothing
    // is logged for it.
    let mover = spawn_for(&mut host, 2, 6, 6);
    let logged = host.log().len();
    let touching = host.submit(
        seat(2),
        Command::UnitMove {
            units: vec![mover],
            path: vec![tile(6, 6), tile(5, 5)],
        },
    );
    assert!(
        matches!(touching, Err(SessionError::Core(_))),
        "a move onto the engaged defender is refused"
    );
    assert_eq!(host.log().len(), logged);
    assert_eq!(unit_at(&host, mover), (6, 6));

    // The battle stands between the two involved seats, and only them.
    assert_eq!(host.state().battles.len(), 1);
    let battle = host.state().battles.iter().next().map(|(_, b)| b.site);
    assert_eq!(battle, Some(tile(5, 5)));
    let _ = defender;
}
