//! Turn start for unit orders (T-031a; TRN-02, AT-UNT-07 subset): the core turn-start phase
//! refills points, clears Done and Wait, keeps Sentry, and follows each Go To as far as the points
//! carry it. Commands go through `apply`, so each check is a real command.
use crate::common::t;

use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::units::{self, Order};
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_std::ids::{SeatId, UnitId, WizardId};

const PLAIN: u32 = 0;
const OCEAN: u32 = 3;

/// Plains cost 2 half points (1 MP); a unit has 2 half points a turn, so it walks one plains step
/// per turn, as the test spearman does.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// One seat with a wizard, the core rules installed, on a 60 × 40 map.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 1).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    run(
        &mut s,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn run(s: &mut GameState, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

fn turn_start(s: &mut GameState) {
    run(
        s,
        Command::SysPhase {
            phase: "test:phase/turnStart".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
        },
    )
    .unwrap();
}

fn end_turn(s: &mut GameState) {
    turn_start(s);
}

fn spawn(s: &mut GameState, x: u16, y: u16) -> u32 {
    let out = run(s, Command::Spawn { x, y }).unwrap();
    match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

fn order(s: &mut GameState, unit: u32, order: Order) {
    run(
        s,
        Command::UnitOrder {
            units: vec![unit],
            order,
        },
    )
    .unwrap();
}

fn pos(s: &GameState, unit: u32) -> (u16, u16) {
    let u = s.units.get(&UnitId(unit)).unwrap();
    (u.x, u.y)
}

fn points(s: &GameState, unit: u32) -> u16 {
    s.units.get(&UnitId(unit)).unwrap().moves_left
}

fn go_to(path: &[(u16, u16)]) -> Order {
    Order::GoTo {
        path: path.iter().map(|&(x, y)| t(x, y)).collect(),
    }
}

fn wizard(s: &GameState) -> WizardId {
    s.wizards.iter().next().map(|(id, _)| *id).unwrap()
}

#[test]
fn turn_start_refills_points_clears_done_and_wait_and_keeps_sentry() {
    let mut s = game();
    let a = spawn(&mut s, 5, 5);
    let b = spawn(&mut s, 6, 5);
    let c = spawn(&mut s, 7, 5);
    run(
        &mut s,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(5, 5), t(6, 5)],
        },
    )
    .unwrap();
    assert_eq!(points(&s, a), 0);
    order(&mut s, a, Order::Done);
    order(&mut s, b, Order::Wait);
    order(&mut s, c, Order::Sentry);
    end_turn(&mut s);
    assert_eq!(points(&s, a), 2, "points refilled");
    assert_eq!(units::turn_order(&s, UnitId(a)), None, "Done cleared");
    assert_eq!(units::turn_order(&s, UnitId(b)), None, "Wait cleared");
    assert_eq!(
        units::standing_order(&s, UnitId(c)),
        Some(Order::Sentry),
        "Sentry kept"
    );
}

#[test]
fn a_go_to_continues_one_step_a_turn_and_ends_at_its_goal() {
    let mut s = game();
    let u = spawn(&mut s, 5, 5);
    order(&mut s, u, go_to(&[(5, 5), (6, 5), (7, 5)]));
    assert_eq!(pos(&s, u), (5, 5), "the order moves nothing when given");
    end_turn(&mut s);
    assert_eq!(pos(&s, u), (6, 5));
    assert_eq!(points(&s, u), 0, "the step spent the turn's point");
    assert_eq!(
        units::standing_order(&s, UnitId(u)),
        Some(go_to(&[(6, 5), (7, 5)]))
    );
    end_turn(&mut s);
    assert_eq!(pos(&s, u), (7, 5));
    assert_eq!(
        units::standing_order(&s, UnitId(u)),
        None,
        "arrived, so the Go To is done"
    );
    let before = s.hash();
    end_turn(&mut s);
    assert_eq!(pos(&s, u), (7, 5), "no order, no move");
    assert_ne!(before, s.hash(), "the turn still moved on");
}

#[test]
fn a_closed_step_cancels_the_go_to_at_turn_start() {
    let mut s = game();
    let u = spawn(&mut s, 5, 5);
    order(&mut s, u, go_to(&[(5, 5), (6, 5), (7, 5)]));
    s.apply(&Command::Debug {
        op: DebugOp::SetTerrain {
            x: 7,
            y: 5,
            terrain: OCEAN,
        },
    })
    .unwrap();
    end_turn(&mut s);
    assert_eq!(pos(&s, u), (5, 5), "the closed path is not walked");
    assert_eq!(
        units::standing_order(&s, UnitId(u)),
        None,
        "the Go To is cancelled"
    );
}

#[test]
fn a_stack_on_a_go_to_stays_together() {
    let mut s = game();
    let a = spawn(&mut s, 5, 5);
    let b = spawn(&mut s, 5, 5);
    run(
        &mut s,
        Command::UnitOrder {
            units: vec![a, b],
            order: go_to(&[(5, 5), (6, 5), (7, 5)]),
        },
    )
    .unwrap();
    end_turn(&mut s);
    assert_eq!(pos(&s, a), (6, 5));
    assert_eq!(pos(&s, b), (6, 5));
    assert_eq!(points(&s, a), points(&s, b));
}

#[test]
fn a_unit_on_a_go_to_is_skipped_by_the_cycle_until_it_arrives() {
    let mut s = game();
    let u = spawn(&mut s, 5, 5);
    let idle = spawn(&mut s, 10, 10);
    order(&mut s, u, go_to(&[(5, 5), (6, 5)]));
    let w = wizard(&s);
    assert_eq!(units::unit_cycle(&s, w, None), Some(UnitId(idle)));
    end_turn(&mut s);
    assert_eq!(
        units::unit_cycle(&s, w, None),
        Some(UnitId(u)),
        "the arrived unit is ready again and has the lower ID"
    );
    assert_eq!(units::standing_order(&s, UnitId(u)), None);
}

#[test]
fn a_go_to_drops_at_turn_start_after_the_unit_was_moved_by_hand() {
    let mut s = game();
    let u = spawn(&mut s, 5, 5);
    order(&mut s, u, go_to(&[(5, 5), (6, 5), (7, 5)]));
    run(
        &mut s,
        Command::UnitMove {
            units: vec![u],
            path: vec![t(5, 5), t(4, 5)],
        },
    )
    .unwrap();
    end_turn(&mut s);
    assert_eq!(
        pos(&s, u),
        (4, 5),
        "a hand move drops the Go To, so it stays put"
    );
}
