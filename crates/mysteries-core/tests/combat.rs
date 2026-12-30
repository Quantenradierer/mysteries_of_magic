//! Battle grid, deployment, battle moves, waiting and turn order (T-036; CMB-01, CMB-06, CMB-20,
//! AT-CMB-01 without walls). Commands go through `apply_envelope`, so each check is a real command.

use crate::common::{act, run, spawn, t, two_seat_game};
use mysteries_combat::{Act, Cell};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_map::map::LayerKey;
use mysteries_map::path::CostTable;
use mysteries_std::ids::{BattleId, SeatId, UnitId};

const PLAIN: u8 = 0;
const HILLS: u8 = 2;

/// Half points: plain 2 (1 MP). A combatant has 4 half points per side phase.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    costs.set(WALKING, HILLS, 4);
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

/// Seat 0 attacks a stack of `defenders` seat 1 units on (5, 5) with one unit from (3, 5).
/// Returns the attacker and the defenders, in ID order, and the battle ID.
fn attack(s: &mut GameState, defenders: u32) -> (u32, Vec<u32>, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let ds: Vec<u32> = (0..defenders).map(|_| spawn(s, 1, 5, 5)).collect();
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle");
    (a, ds, battle)
}

fn at(s: &GameState, battle: BattleId, unit: u32) -> Cell {
    s.battles.get(&battle).unwrap().combatants[&UnitId(unit)].at
}

fn cell(x: u8, y: u8) -> Cell {
    Cell { x, y }
}

#[test]
fn the_field_has_the_configured_size_and_the_contested_tiles_terrain() {
    let mut s = game();
    let site = s.map.index(t(5, 5)).unwrap();
    s.map
        .write(LayerKey::Terrain, site, u32::from(HILLS))
        .unwrap();
    let (_, _, battle) = attack(&mut s, 1);
    let field = &s.battles.get(&battle).unwrap().field;
    assert_eq!((field.width, field.height), (21, 22));
    assert_eq!(field.terrain.len(), 21 * 22);
    assert!(field.terrain.iter().all(|&code| code == HILLS));
}

#[test]
fn the_defenders_deploy_on_the_top_rows_and_the_attackers_on_the_bottom_rows() {
    let mut s = game();
    let (a, ds, battle) = attack(&mut s, 2);
    assert_eq!(
        at(&s, battle, ds[0]),
        cell(8, 0),
        "melee front row, first slot"
    );
    assert_eq!(at(&s, battle, ds[1]), cell(9, 0));
    assert_eq!(
        at(&s, battle, a),
        cell(8, 21),
        "attackers face the defenders from the bottom"
    );
}

#[test]
fn battle_positions_are_not_the_overland_tiles() {
    let mut s = game();
    let (a, _, battle) = attack(&mut s, 1);
    assert_eq!(
        at(&s, battle, a),
        cell(8, 21),
        "the battle has its own cells"
    );
    let unit = s.units.get(&UnitId(a)).unwrap();
    assert_eq!(
        (unit.x, unit.y),
        (4, 5),
        "the overland stack stops on the square it attacked from"
    );
}

#[test]
fn the_defender_acts_first_and_the_attacker_cannot_act_out_of_turn() {
    let mut s = game();
    let (a, ds, battle) = attack(&mut s, 1);
    let before = s.hash();
    assert_eq!(
        act(&mut s, 0, battle, Act::Wait { unit: a }),
        Err(Reject::NotYourTurn)
    );
    assert_eq!(s.hash(), before, "a rejected command changes nothing");
    act(&mut s, 1, battle, Act::Wait { unit: ds[0] }).unwrap();
}

#[test]
fn moving_an_enemy_combatant_is_rejected() {
    let mut s = game();
    let (a, _, battle) = attack(&mut s, 1);
    let start = at(&s, battle, a);
    let before = s.hash();
    assert_eq!(
        act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: a,
                path: vec![start, cell(start.x, start.y - 1)],
            },
        ),
        Err(Reject::NotYourUnit(a))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn a_battle_move_spends_half_points_and_a_path_that_costs_more_is_rejected() {
    let mut s = game();
    let (_, ds, battle) = attack(&mut s, 1);
    let d = ds[0];
    let from = at(&s, battle, d);
    let one = cell(from.x + 1, from.y);
    let two = cell(from.x + 2, from.y);
    let three = cell(from.x + 3, from.y);
    let before = s.hash();
    assert_eq!(
        act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: d,
                path: vec![from, one, two, three]
            }
        ),
        Err(Reject::NoMovePoints)
    );
    assert_eq!(s.hash(), before);
    act(
        &mut s,
        1,
        battle,
        Act::Move {
            unit: d,
            path: vec![from, one, two],
        },
    )
    .unwrap();
    assert_eq!(at(&s, battle, d), two);
    let left = s.battles.get(&battle).unwrap().combatants[&UnitId(d)].moves;
    assert_eq!(left, 0, "two plain steps use the four half points");
}

#[test]
fn t950_one_mp_unit_can_step_once_per_turn_on_rough_battle_terrain() {
    let mut s = game();
    s.ruleset_mut().move_points = 2;
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 3, 4); // hills / forest / tundra
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 4, 6); // mountain
    for terrain in [3u8, 4u8] {
        let mut s = s.clone();
        s.map
            .write(
                mysteries_map::LayerKey::Terrain,
                60 * 5 + 4,
                u32::from(terrain),
            )
            .unwrap();
        let (_, ds, battle) = attack(&mut s, 1);
        let d = ds[0];
        let from = at(&s, battle, d);
        let next = cell(from.x + 1, from.y);
        assert!(act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: d,
                path: vec![from, next]
            }
        )
        .is_ok());
        assert_eq!(at(&s, battle, d), next);
        assert_eq!(
            s.battles.get(&battle).unwrap().combatants[&UnitId(d)].moves,
            0
        );
        // With 0 points left, a second step is refused.
        assert_eq!(
            act(
                &mut s,
                1,
                battle,
                Act::Move {
                    unit: d,
                    path: vec![next, cell(next.x + 1, next.y)]
                }
            ),
            Err(Reject::NoMovePoints)
        );
    }
}

#[test]
fn a_battle_step_into_a_combatant_is_rejected() {
    let mut s = game();
    let (_, ds, battle) = attack(&mut s, 2);
    let from = at(&s, battle, ds[0]);
    let into = at(&s, battle, ds[1]);
    assert_eq!(
        act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: ds[0],
                path: vec![from, into]
            }
        ),
        Err(Reject::BattleOccupied(1))
    );
}

#[test]
fn a_path_must_start_on_the_combatant_and_move_one_cell_at_a_time() {
    let mut s = game();
    let (_, ds, battle) = attack(&mut s, 1);
    let from = at(&s, battle, ds[0]);
    assert_eq!(
        act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: ds[0],
                path: vec![cell(0, 0), from]
            }
        ),
        Err(Reject::NotOnPathStart(ds[0]))
    );
    assert_eq!(
        act(
            &mut s,
            1,
            battle,
            Act::Move {
                unit: ds[0],
                path: vec![from, cell(from.x + 2, from.y)]
            }
        ),
        Err(Reject::PathBroken(1))
    );
}

#[test]
fn a_wait_is_taken_once_and_the_unit_still_has_to_finish() {
    let mut s = game();
    let (_, ds, battle) = attack(&mut s, 2);
    act(&mut s, 1, battle, Act::Wait { unit: ds[0] }).unwrap();
    assert_eq!(
        act(&mut s, 1, battle, Act::Wait { unit: ds[0] }),
        Err(Reject::AlreadyWaiting(ds[0]))
    );
    assert_eq!(s.battles.get(&battle).unwrap().active, 0);
    act(&mut s, 1, battle, Act::Done { unit: ds[1] }).unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().active,
        0,
        "the waiting unit still has to finish, so the defender keeps the turn"
    );
    act(&mut s, 1, battle, Act::Done { unit: ds[0] }).unwrap();
    assert_eq!(s.battles.get(&battle).unwrap().active, 1);
    assert_eq!(
        act(&mut s, 1, battle, Act::Done { unit: ds[0] }),
        Err(Reject::NotYourTurn),
        "the attacker now acts, so the defender cannot touch its units"
    );
}

#[test]
fn a_finished_unit_takes_no_more_commands() {
    let mut s = game();
    let (_, ds, battle) = attack(&mut s, 2);
    act(&mut s, 1, battle, Act::Done { unit: ds[0] }).unwrap();
    assert_eq!(
        act(&mut s, 1, battle, Act::Done { unit: ds[0] }),
        Err(Reject::UnitDone(ds[0]))
    );
    assert_eq!(
        act(&mut s, 1, battle, Act::Wait { unit: ds[0] }),
        Err(Reject::UnitDone(ds[0]))
    );
}

#[test]
fn a_side_that_has_finished_hands_over_and_the_turn_counter_rises_when_the_defender_returns() {
    let mut s = game();
    let (a, ds, battle) = attack(&mut s, 1);
    let d = ds[0];
    let from = at(&s, battle, d);
    act(
        &mut s,
        1,
        battle,
        Act::Move {
            unit: d,
            path: vec![from, cell(9, 0)],
        },
    )
    .unwrap();
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().active,
        1,
        "the attacker acts next"
    );
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    let b = s.battles.get(&battle).unwrap();
    assert_eq!((b.active, b.turn), (0, 2));
    let refilled = &b.combatants[&UnitId(d)];
    assert_eq!(
        (refilled.moves, refilled.done, refilled.waiting),
        (4, false, false)
    );
    assert_eq!(refilled.at, cell(9, 0), "the position survives the turn");
}

#[test]
fn a_battle_act_for_an_unknown_battle_is_rejected() {
    let mut s = game();
    attack(&mut s, 1);
    assert_eq!(
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: 999,
                act: Act::Done { unit: 1 }
            }
        ),
        Err(Reject::UnknownBattle(999))
    );
}

/// Every act the side to act could try, with a move to each of the eight neighbours and one two
/// cells away, a melee on every foe whether adjacent or not, a ranged shot on every foe, a breach
/// on each adjacent wall, Wait, Flee and Done. The oracle for `legal_acts`: the listed acts must
/// be exactly those the core accepts.
fn candidate_acts(s: &GameState, battle: BattleId) -> Vec<Act> {
    let b = s.battles.get(&battle).unwrap();
    let active = usize::from(b.active);
    let mut out = Vec::new();
    for unit in &b.sides[active].units {
        let at = b.combatants[unit].at;
        for dy in -2i16..=2 {
            for dx in -2i16..=2 {
                let (x, y) = (i16::from(at.x) + dx, i16::from(at.y) + dy);
                let (Ok(x), Ok(y)) = (u8::try_from(x), u8::try_from(y)) else {
                    continue;
                };
                let to = cell(x, y);
                if (dx, dy) != (0, 0) && b.field.contains(to) {
                    out.push(Act::Move {
                        unit: unit.0,
                        path: vec![at, to],
                    });
                }
                if (dx, dy) != (0, 0) && b.field.wall_at(to) {
                    out.push(Act::Breach {
                        unit: unit.0,
                        target: to,
                    });
                }
            }
        }
        for foe in &b.sides[1 - active].units {
            out.push(Act::Melee {
                unit: unit.0,
                target: foe.0,
            });
            out.push(Act::Ranged {
                unit: unit.0,
                target: foe.0,
            });
        }
        out.push(Act::Summon { unit: unit.0 });
        out.push(Act::Wait { unit: unit.0 });
        out.push(Act::Flee { unit: unit.0 });
        out.push(Act::Done { unit: unit.0 });
    }
    out
}

#[test]
fn legal_acts_are_exactly_the_acts_the_core_accepts() {
    let mut s = game();
    let (attacker, ds, battle) = attack(&mut s, 2);
    // The defenders (seat 1) act first, and their stack stands far from the attacker.
    let listed = mysteries_core::battle::legal_acts(&s, SeatId(1), battle);
    let accepted: Vec<Act> = candidate_acts(&s, battle)
        .into_iter()
        .filter(|a| mysteries_core::battle::check_act(&s, SeatId(1), battle, a).is_ok())
        .collect();
    assert_eq!(listed.len(), accepted.len());
    assert!(listed.iter().all(|a| accepted.contains(a)));
    assert!(accepted.iter().all(|a| listed.contains(a)));
    // A melee on the far attacker is refused, so it is not listed.
    assert!(!mysteries_combat::adjacent(
        at(&s, battle, ds[0]),
        at(&s, battle, attacker)
    ));
    let far = Act::Melee {
        unit: ds[0],
        target: attacker,
    };
    assert!(!listed.contains(&far));
    assert!(act(&mut s, 1, battle, far).is_err());
    // The seat that is not to act has no legal acts; its refused Done is not listed either.
    assert!(mysteries_core::battle::legal_acts(&s, SeatId(0), battle).is_empty());
    assert!(act(&mut s, 0, battle, Act::Done { unit: attacker }).is_err());
    // A listed act is accepted by the command itself.
    let first = listed[0].clone();
    assert!(act(&mut s, 1, battle, first).is_ok());
}

#[test]
fn movable_units_leave_out_the_engaged_ones() {
    let mut s = game();
    let (attacker, ds, _battle) = attack(&mut s, 2);
    // Both stacks are in the battle, so neither seat has a unit it may move overland.
    assert!(!mysteries_core::units::movable(&s, SeatId(0)).contains(&UnitId(attacker)));
    assert!(mysteries_core::units::movable(&s, SeatId(1))
        .iter()
        .all(|u| !ds.contains(&u.0)));
    // A fresh unit with points left, outside any battle, is movable.
    let fresh = spawn(&mut s, 0, 40, 30);
    assert_eq!(
        mysteries_core::units::movable(&s, SeatId(0)),
        vec![UnitId(fresh)]
    );
}
