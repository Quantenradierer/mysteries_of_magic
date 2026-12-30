//! T-048 acceptance (engine part, AT-MP-01): several local seats in one session under
//! `core.sequential`. Each seat's view and patch stream holds only its own fog, a decision is
//! offered only to its seat, and an `auto` seat answers with the default.

use crate::common::seat;
use std::collections::BTreeMap;

use mysteries_core::debug::DebugOp;
use mysteries_core::state::{SeatController, TableKey};
use mysteries_core::{Command, GameState};
use mysteries_map::MapState;
use mysteries_session::filter::{apply, ViewOp};
use mysteries_session::hotseat::{HotseatSession, LocalBatch};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_session::{ControllerKind, Input, SessionHost};
use mysteries_std::ids::SeatId;

fn kinds() -> BTreeMap<SeatId, ControllerKind> {
    [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Local),
        (seat(2), ControllerKind::Passive),
    ]
    .into_iter()
    .collect()
}

/// The game before any input: a 60 × 40 debug map with three seats.
fn initial_state() -> GameState {
    let mut state = GameState::new_debug(7, 60, 40);
    state.map = MapState::with_seats(state.map.planes.clone(), 3).unwrap();
    state
}

/// Seats 0 and 1 are local humans with a wizard each; seat 2 is passive and has no wizard.
fn session() -> HotseatSession {
    let mut hot = HotseatSession::new(initial_state(), kinds());
    for s in [0, 1] {
        hot.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        hot.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    hot
}

/// A debug op that seat `by` sends to open a probe decision for seat `for_seat`.
fn open_probe(hot: &mut HotseatSession, for_seat: u32, by: u32) -> Vec<LocalBatch> {
    hot.submit(
        seat(by),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: for_seat },
        },
    )
    .unwrap()
}

/// The unit rows a seat's view holds that the other seat's view does not, by key.
fn units_only_in(a: &SeatView, b: &SeatView) -> Vec<Vec<u8>> {
    a.entities
        .iter()
        .filter(|(k, _)| k.0 == TableKey::Units && !b.entities.contains_key(*k))
        .map(|(k, _)| k.1.clone())
        .collect()
}

fn for_seat(batches: &[LocalBatch], n: u32) -> Vec<&LocalBatch> {
    batches.iter().filter(|b| b.seat == seat(n)).collect()
}

fn has_decision(view: &SeatView) -> bool {
    view.entities.keys().any(|k| k.0 == TableKey::Decisions)
}

#[test]
fn at_mp_01_a_seat_view_holds_only_its_own_fog_after_the_other_seat_ends_its_turn() {
    let mut hot = session();
    let mut batches = Vec::new();
    // Seat 0 spawns a unit at (10, 10), in its own sight, then ends its turn.
    batches.extend(
        hot.submit(seat(0), Command::Spawn { x: 10, y: 10 })
            .unwrap(),
    );
    batches.extend(hot.turn_ready(seat(0)).unwrap());
    assert_eq!(hot.host().active_seat(), Some(seat(1)));
    let seat1_batches = for_seat(&batches, 1).len();
    assert!(
        seat1_batches > 0,
        "seat 1 receives the batches of seat 0's turn"
    );

    let state = hot.host().state();
    // Each view equals a fresh projection of its own scope: nothing is held from the other seat.
    assert_eq!(
        hot.view(seat(0)).unwrap(),
        &project(state, ViewScope::Seat(seat(0)))
    );
    assert_eq!(
        hot.view(seat(1)).unwrap(),
        &project(state, ViewScope::Seat(seat(1)))
    );

    // Seat 0's unit is outside seat 1's sight: seat 1 holds no row of it, and no unit row
    // reached seat 1's stream that it could not see.
    let seat0_only = units_only_in(
        &project(state, ViewScope::Seat(seat(0))),
        &project(state, ViewScope::Seat(seat(1))),
    );
    assert!(
        !seat0_only.is_empty(),
        "seat 0 has a unit seat 1 cannot see"
    );
    for key in &seat0_only {
        assert!(!hot
            .view(seat(1))
            .unwrap()
            .entities
            .keys()
            .any(|k| k.1 == *key));
    }
    for batch in for_seat(&batches, 1) {
        for op in &batch.patch.ops {
            if let ViewOp::Put { table, key, .. } = op {
                if *table == TableKey::Units {
                    assert!(!seat0_only.contains(key), "seat 1 was sent seat 0's unit");
                }
            }
        }
    }
}

#[test]
fn each_seat_stream_rebuilds_its_view_from_the_start() {
    let mut hot = session();
    let mut views: BTreeMap<u32, SeatView> = [0, 1, 2]
        .into_iter()
        .map(|n| (n, project(hot.host().state(), ViewScope::Seat(seat(n)))))
        .collect();
    let mut all = Vec::new();
    all.extend(
        hot.submit(seat(0), Command::Spawn { x: 10, y: 10 })
            .unwrap(),
    );
    all.extend(hot.turn_ready(seat(0)).unwrap());
    all.extend(
        hot.submit(seat(1), Command::Spawn { x: 50, y: 30 })
            .unwrap(),
    );
    all.extend(hot.turn_ready(seat(1)).unwrap());
    for batch in &all {
        apply(views.get_mut(&batch.seat.0).unwrap(), &batch.patch);
    }
    for n in [0, 1] {
        assert_eq!(&views[&n], hot.view(seat(n)).unwrap(), "seat {n}'s stream");
    }
}

#[test]
fn a_decision_is_offered_only_to_the_seat_it_belongs_to() {
    let mut hot = session();
    open_probe(&mut hot, 0, 0);
    assert!(has_decision(hot.view(seat(0)).unwrap()));
    assert!(!has_decision(hot.view(seat(1)).unwrap()));
    assert!(!has_decision(hot.view(seat(2)).unwrap()));

    // Seat 1 is offered nothing of it, in its stream either.
    let batches = open_probe(&mut hot, 1, 0);
    for batch in for_seat(&batches, 2) {
        assert!(batch
            .patch
            .ops
            .iter()
            .all(|op| !matches!(op, ViewOp::Put { table, .. } if *table == TableKey::Decisions)));
    }
    assert!(!has_decision(hot.view(seat(2)).unwrap()));
}

#[test]
fn an_auto_seat_answers_its_open_decision_with_the_default() {
    let mut hot = session();
    open_probe(&mut hot, 1, 0);
    hot.turn_ready(seat(0)).unwrap();
    let before = hot.host().log().len();

    hot.set_auto(seat(1), true).unwrap();

    assert!(hot.is_auto(seat(1)));
    let tail: Vec<&Input> = hot.host().log()[before..]
        .iter()
        .map(|e| &e.input)
        .collect();
    assert_eq!(tail.len(), 1, "one Decide: {tail:?}");
    match tail[0] {
        Input::Command {
            cmd: Command::Decide { option, .. },
        } => assert_eq!(option, "b", "the probe's default"),
        other => panic!("expected a Decide, got {other:?}"),
    }
    assert!(!hot
        .host()
        .state()
        .decisions
        .iter()
        .any(|(_, d)| d.seat == seat(1)));
    assert!(!has_decision(hot.view(seat(1)).unwrap()));
}

#[test]
fn an_auto_seat_answers_a_decision_opened_later_too() {
    let mut hot = session();
    hot.set_auto(seat(1), true).unwrap();
    open_probe(&mut hot, 1, 0);
    assert!(hot.host().state().decisions.is_empty());
    let last = hot.host().log().last().unwrap();
    assert_eq!(last.seat, seat(1));
}

#[test]
fn a_hotseat_log_replays_to_the_same_hashes() {
    let mut hot = session();
    hot.submit(seat(0), Command::Spawn { x: 10, y: 10 })
        .unwrap();
    open_probe(&mut hot, 1, 0);
    hot.turn_ready(seat(0)).unwrap();
    hot.set_auto(seat(1), true).unwrap();
    hot.turn_ready(seat(1)).unwrap();
    let log = hot.host().log().to_vec();

    let replayed = SessionHost::replay(initial_state(), kinds(), &log).expect("the log replays");
    assert_eq!(replayed.log(), log.as_slice());
    assert_eq!(replayed.state().hash(), hot.host().state().hash());
}

#[test]
fn time_stop_skips_rival_turns_in_sequential_session() {
    use mysteries_core::state::{Enchantment, TargetRef};
    use mysteries_core::tx::transact;
    use mysteries_core::Reject;
    use mysteries_std::ids::WizardId;

    let mut state = initial_state();
    mysteries_rules_core::install(&mut state);
    for s in [0, 1] {
        state
            .apply(&Command::SetSeat {
                seat: seat(s),
                controller: SeatController::LocalHuman,
            })
            .unwrap();
        state
            .apply(&Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    transact(&mut state, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: WizardId(1),
            record: mysteries_rules_core::turn_skip::TIME_STOP.into(),
            upkeep: 200,
            cost: 1500,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    let mut hot = HotseatSession::new(state, kinds());
    assert_eq!(hot.host().awaiting_seats(), vec![seat(0)]);
    assert!(hot.host().is_seat_skipped(seat(1)));
    assert!(!hot.host().is_seat_skipped(seat(0)));

    let err = hot
        .submit(seat(1), Command::Spawn { x: 10, y: 10 })
        .unwrap_err();
    assert!(matches!(err, mysteries_session::SessionError::NotYourTurn));

    hot.turn_ready(seat(0)).unwrap();
    assert_eq!(hot.host().awaiting_seats(), vec![seat(0)]);
    let err2 = hot
        .submit(seat(1), Command::Spawn { x: 10, y: 10 })
        .unwrap_err();
    assert!(matches!(err2, mysteries_session::SessionError::NotYourTurn));
}
