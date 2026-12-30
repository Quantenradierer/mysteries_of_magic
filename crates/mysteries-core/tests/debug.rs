//! T-009a acceptance: the debug command family. Debug ops are refused unless the game was
//! created with `Meta.debug`, every op writes only through `Tx` (so its patch undoes exactly),
//! and each accepted op emits `debug.applied`.

use mysteries_core::debug::DebugOp;
use mysteries_core::decision::PROBE_KIND;
use mysteries_core::state::{SeatController, StreamKey};
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject, Visibility};
use mysteries_std::ids::{DecisionId, SeatId, WizardId};
use mysteries_std::rng::Rng;

fn env(seat: u32, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 1,
        seat: SeatId(seat),
        turn: 1,
        client_ref: None,
        cmd,
    }
}

fn debug(op: DebugOp) -> Command {
    Command::Debug { op }
}

/// Seat 0 is a local human with wizard 1; seat 1 is a remote human.
fn setup(debug_game: bool) -> GameState {
    let mut s = if debug_game {
        GameState::new_debug(7, 60, 40)
    } else {
        GameState::new(7, 60, 40)
    };
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::RemoteHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

/// One valid op of every kind, aimed at the wizard and seats `setup` makes.
fn all_ops() -> Vec<DebugOp> {
    vec![
        DebugOp::SetWizardGold {
            wizard: 1,
            gold: 500,
        },
        DebugOp::GiveGold {
            wizard: 1,
            amount: 25,
        },
        DebugOp::AddUnit { x: 3, y: 4 },
        DebugOp::SetRngStream {
            name: "core".into(),
            key: 0,
            seed: 42,
        },
        DebugOp::OpenTestDecision { seat: 0 },
    ]
}

fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<Outcome, Reject> {
    s.apply_envelope(&env(seat, cmd))
}

#[test]
fn debug_ops_are_refused_in_a_normal_game_and_change_nothing() {
    for op in all_ops() {
        let mut s = setup(false);
        let before = s.hash();
        assert_eq!(
            run(&mut s, 0, debug(op.clone())).map(|_| ()),
            Err(Reject::DebugDisabled),
            "{op:?}"
        );
        assert_eq!(before, s.hash(), "{op:?} changed a normal game");
    }
}

#[test]
fn debug_ops_are_accepted_in_a_debug_game() {
    for op in all_ops() {
        let mut s = setup(true);
        assert!(run(&mut s, 0, debug(op.clone())).is_ok(), "{op:?}");
    }
}

#[test]
fn every_debug_op_patch_undoes_exactly() {
    for op in all_ops() {
        let mut s = setup(true);
        let before = s.hash();
        let outcome = run(&mut s, 0, debug(op.clone())).unwrap();
        assert_eq!(outcome.hash, s.hash(), "{op:?}");
        outcome.patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before, "inverse of {op:?}");
        outcome.patch.apply(&mut s);
        assert_eq!(s.hash(), outcome.hash, "forward again after {op:?}");
    }
}

#[test]
fn each_accepted_op_emits_debug_applied_with_its_name() {
    let names = [
        "set_wizard_gold",
        "give_gold",
        "add_unit",
        "set_rng_stream",
        "open_test_decision",
    ];
    for (op, name) in all_ops().into_iter().zip(names) {
        let mut s = setup(true);
        let out = run(&mut s, 0, debug(op.clone())).unwrap();
        let applied: Vec<_> = out
            .events
            .iter()
            .filter(|e| matches!(&e.kind, EventKind::DebugApplied { op } if op == name))
            .collect();
        assert_eq!(applied.len(), 1, "{op:?} emits debug.applied({name})");
        assert_eq!(applied[0].vis, Visibility::All);
    }
}

#[test]
fn debug_flag_is_part_of_the_state_and_its_hash() {
    let normal = GameState::new(7, 60, 40);
    let debug_game = GameState::new_debug(7, 60, 40);
    assert!(!normal.meta().debug);
    assert!(debug_game.meta().debug);
    assert_ne!(normal.hash(), debug_game.hash());
}

#[test]
fn set_wizard_gold_sets_the_field_and_rejects_unknown_wizards() {
    let mut s = setup(true);
    run(
        &mut s,
        0,
        debug(DebugOp::SetWizardGold {
            wizard: 1,
            gold: 500,
        }),
    )
    .unwrap();
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, 500);

    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            debug(DebugOp::SetWizardGold { wizard: 9, gold: 1 })
        )
        .map(|_| ()),
        Err(Reject::UnknownWizard(9))
    );
    assert_eq!(before, s.hash());
}

#[test]
fn give_gold_adds_and_rejects_overflow_without_changing_anything() {
    let mut s = setup(true);
    run(
        &mut s,
        0,
        debug(DebugOp::GiveGold {
            wizard: 1,
            amount: 25,
        }),
    )
    .unwrap();
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, 25);

    run(
        &mut s,
        0,
        debug(DebugOp::SetWizardGold {
            wizard: 1,
            gold: i64::MAX,
        }),
    )
    .unwrap();
    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            debug(DebugOp::GiveGold {
                wizard: 1,
                amount: 1
            })
        )
        .map(|_| ()),
        Err(Reject::Overflow)
    );
    assert_eq!(before, s.hash());
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, i64::MAX);
}

#[test]
fn add_unit_places_a_unit_inside_the_map_and_rejects_outside() {
    let mut s = setup(true);
    run(&mut s, 0, debug(DebugOp::AddUnit { x: 3, y: 4 })).unwrap();
    // IDs come from the shared counter (the wizard took one), so find the unit by its tile.
    let placed: Vec<_> = s
        .units
        .iter()
        .filter(|(_, u)| (u.x, u.y) == (3, 4))
        .collect();
    assert_eq!(placed.len(), 1);
    assert!(placed[0].0 .0 > 1);

    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, debug(DebugOp::AddUnit { x: 70, y: 0 })).map(|_| ()),
        Err(Reject::OutOfBounds)
    );
    assert_eq!(before, s.hash());
}

#[test]
fn set_rng_stream_replaces_one_stream_from_a_seed() {
    let mut s = setup(true);
    run(
        &mut s,
        0,
        debug(DebugOp::SetRngStream {
            name: "core".into(),
            key: 0,
            seed: 42,
        }),
    )
    .unwrap();
    let stream = StreamKey {
        name: "core".into(),
        key: 0,
    };
    assert_eq!(s.rng.get(&stream), Some(&Rng::from_seed(42)));

    // The next roll on the core stream is the one a fresh generator from the seed gives.
    let out = run(&mut s, 0, Command::Roll { sides: 10 }).unwrap();
    let value = out.events.iter().find_map(|e| match e.kind {
        EventKind::Rolled { value, .. } => Some(value),
        _ => None,
    });
    assert_eq!(value, Some(Rng::from_seed(42).die(10)));
}

#[test]
fn open_test_decision_pauses_and_decide_resumes() {
    let mut s = setup(true);
    let before_counter = s.meta().counter;
    let out = run(&mut s, 0, debug(DebugOp::OpenTestDecision { seat: 0 })).unwrap();
    let decision = out
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired {
                decision,
                seat,
                kind,
            } if *seat == 0 && kind == PROBE_KIND => Some(*decision),
            _ => None,
        })
        .expect("decision.required for the probe");
    assert!(s.decisions.get(&DecisionId(decision)).is_some());
    assert_eq!(s.meta().counter, before_counter, "the rule waits");

    run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "a".into(),
        },
    )
    .unwrap();
    assert_eq!(s.meta().counter, before_counter + 1);
    assert!(s.decisions.get(&DecisionId(decision)).is_none());
}

#[test]
fn open_test_decision_for_an_unknown_seat_is_rejected() {
    let mut s = setup(true);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, debug(DebugOp::OpenTestDecision { seat: 9 })).map(|_| ()),
        Err(Reject::UnknownSeat(9))
    );
    assert_eq!(before, s.hash());
}
