//! Attacks and battle records (T-035; UNT-08 stack vs stack, CMB-01, AT-UNT-08). Commands go
//! through `apply_envelope`, so each check is a real command.

use crate::common::{moves, order, run, spawn, t, two_seat_game, wizard};
use mysteries_core::battle::{self, COMBAT_STREAM};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{BattleKind, StreamKey};
use mysteries_core::units::{self, Order};
use mysteries_core::{Command, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_std::ids::{BattleId, UnitId};

const PLAIN: u32 = 0;

/// Half points: plain 2 (1 MP). A stack has 4 half points, so it can take two plain steps.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// Two seats with a wizard each, on a 60 × 40 map.
fn game() -> GameState {
    two_seat_game(ruleset())
}

fn pos(s: &GameState, unit: u32) -> (u16, u16) {
    let u = s.units.get(&UnitId(unit)).unwrap();
    (u.x, u.y)
}

/// The battle ID carried by the `BattleStarted` event of `out`.
fn battle_of(out: &Outcome) -> u32 {
    out.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(battle),
            _ => None,
        })
        .expect("a battle started")
}

/// Attacker on seat 0 at (5,5), defender on seat 1 at (6,5). Returns (attacker, defender).
fn duel(s: &mut GameState) -> (u32, u32) {
    (spawn(s, 0, 5, 5), spawn(s, 1, 6, 5))
}

#[test]
fn moving_into_an_enemy_stack_starts_a_battle() {
    let mut s = game();
    let (a, d) = duel(&mut s);
    let out = moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    let id = battle_of(&out);
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::HookRaised {
            hook: "combat.start".into()
        }));
    let b = s.battles.get(&BattleId(id)).unwrap();
    assert_eq!(b.site, t(6, 5));
    assert_eq!(b.kind, BattleKind::Field);
    assert_eq!(b.turn, 1);
    assert_eq!(b.active, 0, "the defender acts first");
    assert_eq!(b.sides[0].wizard, Some(wizard(&s, 1)));
    assert_eq!(b.sides[0].units, vec![UnitId(d)]);
    assert_eq!(b.sides[1].wizard, Some(wizard(&s, 0)));
    assert_eq!(b.sides[1].units, vec![UnitId(a)]);
    assert_eq!(
        pos(&s, a),
        (5, 5),
        "the attacker stays on the square it attacks from"
    );
    assert_eq!(pos(&s, d), (6, 5));
}

#[test]
fn a_move_onto_an_empty_tile_next_to_an_enemy_starts_no_battle() {
    let mut s = game();
    let (a, _d) = duel(&mut s);
    moves(&mut s, 0, &[a], &[(5, 5), (4, 5)]).unwrap();
    assert!(s.battles.is_empty());
}

#[test]
fn an_attack_walks_to_the_square_it_attacks_from_first() {
    let mut s = game();
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 6, 5);
    let out = moves(&mut s, 0, &[a], &[(3, 5), (4, 5), (5, 5), (6, 5)]).unwrap();
    assert_eq!(pos(&s, a), (5, 5));
    assert_eq!(s.units.get(&UnitId(a)).unwrap().moves_left, 0);
    let b = s.battles.get(&BattleId(battle_of(&out))).unwrap();
    assert_eq!(b.sides[0].units, vec![UnitId(d)]);
}

#[test]
fn an_attack_needs_the_points_to_reach_the_attacking_square() {
    let mut s = game();
    *s.ruleset_mut() = Ruleset {
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..ruleset()
    };
    let a = spawn(&mut s, 0, 3, 5);
    spawn(&mut s, 1, 6, 5);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[a], &[(3, 5), (4, 5), (5, 5), (6, 5)]),
        Err(Reject::NoMovePoints)
    );
    assert_eq!(s.hash(), before, "a rejected command changes nothing");
    assert!(s.battles.is_empty());
}

#[test]
fn moving_through_an_enemy_is_rejected() {
    let mut s = game();
    let a = spawn(&mut s, 0, 3, 5);
    spawn(&mut s, 1, 4, 5);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[a], &[(3, 5), (4, 5), (5, 5)]),
        Err(Reject::EnemyOnPath(1))
    );
    assert_eq!(s.hash(), before);
    assert!(s.battles.is_empty());
}

#[test]
fn a_move_onto_a_friendly_stack_is_a_plain_move() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    spawn(&mut s, 0, 6, 5);
    moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    assert!(s.battles.is_empty());
    assert_eq!(pos(&s, a), (6, 5));
}

#[test]
fn a_stack_of_friends_and_enemies_cannot_be_entered() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    spawn(&mut s, 0, 6, 5);
    spawn(&mut s, 1, 6, 5);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]),
        Err(Reject::MixedStack)
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn engaged_units_reject_moves_orders_and_toy_moves_until_the_battle_ends() {
    let mut s = game();
    let (a, d) = duel(&mut s);
    let c = spawn(&mut s, 0, 6, 4);
    moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    let before = s.hash();

    assert_eq!(
        moves(&mut s, 1, &[d], &[(6, 5), (7, 5)]),
        Err(Reject::Engaged(d))
    );
    assert_eq!(
        order(&mut s, 0, &[a], Order::Sentry),
        Err(Reject::Engaged(a))
    );
    assert_eq!(
        run(
            &mut s,
            0,
            Command::Move {
                unit: a,
                dx: 1,
                dy: 0
            }
        ),
        Err(Reject::Engaged(a))
    );
    // A third stack cannot walk into the fight either.
    assert_eq!(
        moves(&mut s, 0, &[c], &[(6, 4), (6, 5)]),
        Err(Reject::Engaged(d))
    );
    assert_eq!(s.hash(), before, "rejected commands change nothing");
}

#[test]
fn second_battle_for_same_wizard_is_refused_with_engaged() {
    let mut s = game();
    let (a, _d) = duel(&mut s);
    let e = spawn(&mut s, 0, 9, 10);
    let _f = spawn(&mut s, 1, 10, 10);
    moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(
        moves(&mut s, 0, &[e], &[(9, 10), (10, 10)]),
        Err(Reject::Engaged(e))
    );
    assert_eq!(s.battles.len(), 1);
}

#[test]
fn battles_run_side_by_side_and_keep_their_own_streams() {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 4).unwrap();
    *s.ruleset_mut() = ruleset();
    for seat in 0..4u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: mysteries_std::ids::SeatId(seat),
                controller: mysteries_core::state::SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(
            &mut s,
            seat,
            Command::CreateWizard {
                seat: mysteries_std::ids::SeatId(seat),
            },
        )
        .unwrap();
    }
    let (a, _d) = duel(&mut s);
    let e = spawn(&mut s, 2, 9, 10);
    let f = spawn(&mut s, 3, 10, 10);
    let first = battle_of(&moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap());
    let second = battle_of(&moves(&mut s, 2, &[e], &[(9, 10), (10, 10)]).unwrap());
    assert_ne!(first, second);
    assert_eq!(s.battles.len(), 2);
    assert_eq!(
        s.battles.get(&BattleId(second)).unwrap().sides[0].units,
        vec![UnitId(f)]
    );

    let seed = s.meta().seed;
    for id in [first, second] {
        let key = StreamKey {
            name: COMBAT_STREAM.into(),
            key: u64::from(id),
        };
        let expected = mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
            seed,
            COMBAT_STREAM,
            u64::from(id),
        ));
        assert_eq!(
            s.rng.get(&key),
            Some(&expected),
            "stream keyed by battle {id}"
        );
    }
}

#[test]
fn the_same_attack_gives_the_same_hash() {
    let play = || {
        let mut s = game();
        let (a, _d) = duel(&mut s);
        moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
        s.hash()
    };
    assert_eq!(play(), play());
}

#[test]
fn the_battle_record_engages_both_stacks() {
    let mut s = game();
    let (a, d) = duel(&mut s);
    moves(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    assert!(battle::engaged(&s, UnitId(a)));
    assert!(battle::engaged(&s, UnitId(d)));
}

/// Runs the turn-start walk through a pipeline phase, as the core turn start does.
fn turn_start(s: &mut GameState) {
    fn rule(tx: &mut mysteries_core::Tx) -> Result<(), Reject> {
        units::turn_start(tx)
    }
    s.phase_rules_mut().register("test:battles/turnStart", rule);
    run(
        s,
        0,
        Command::SysPhase {
            phase: "test:phase/turnStart".into(),
            rule: "test:battles/turnStart".into(),
        },
    )
    .unwrap();
}

#[test]
fn a_go_to_into_an_enemy_is_cancelled_at_turn_start_and_starts_no_battle() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    run(
        &mut s,
        0,
        Command::UnitOrder {
            units: vec![a],
            order: Order::GoTo {
                path: vec![t(5, 5), t(6, 5)],
            },
        },
    )
    .unwrap();
    spawn(&mut s, 1, 6, 5);
    turn_start(&mut s);
    assert_eq!(pos(&s, a), (5, 5), "a Go To never attacks");
    assert_eq!(units::standing_order(&s, UnitId(a)), None);
    assert!(s.battles.is_empty());
}
