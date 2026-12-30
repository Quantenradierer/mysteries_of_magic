//! Battle end in the core (T-038; design, design): the `combat.end` step runs through the
//! `BattleRules` registry, the core removes the battle record and its stream, and a melee that
//! could end a battle is refused when no end rule is registered. Test rules only; no content.

use crate::common::{act, hooks, kill, run, spawn, t, two_seat_game};
use mysteries_combat::{Act, Cell};
use mysteries_core::battle::{self, COMBAT_END, COMBAT_STREAM, MELEE_RULE};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{BattleWriter, StreamKey};
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Reject, Tx, Visibility};
use mysteries_map::path::CostTable;
use mysteries_std::ids::{BattleId, UnitId};

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, 0, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

fn game() -> GameState {
    two_seat_game(ruleset())
}

fn set(s: &mut GameState, unit: u32, key: &str, value: i64) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitComponent {
                unit,
                key: key.into(),
                value,
            },
        },
    )
    .unwrap();
}

/// Attacker on seat 0 at (3,5) walks onto the defender at (5,5). Returns (attacker, defender,
/// battle ID).
fn attack(s: &mut GameState) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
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
    (a, d, battle)
}

/// Ends the defender's phase and walks the attacker to (8, 1), next to the defender's slot.
fn close_in(s: &mut GameState, battle: BattleId, d: u32, a: u32) {
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let path: Vec<Cell> = (1..=21u8).rev().map(|y| Cell { x: 8, y }).collect();
    act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
}

/// Test strike: removes both the attacker and the target, so both sides fall.
fn kill_both(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
    combatants.remove(&target);
    combatants.remove(&attacker);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

/// Test end rule: reports the winning side it was given.
fn end_reports_winner(
    _tx: &mut Tx,
    _battle: BattleId,
    winner: u8,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    Ok(vec![(
        EventKind::HookRaised {
            hook: format!("test.end.{winner}"),
        },
        Visibility::All,
    )])
}

#[test]
fn a_melee_is_refused_when_no_end_rule_is_registered() {
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill);
    let (a, d, battle) = attack(&mut s);
    close_in(&mut s, battle, d, a);
    let before = s.canonical_bytes();
    assert_eq!(
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }),
        Err(Reject::NoEndRule),
        "a melee may end the battle, so it needs the end rule"
    );
    assert_eq!(s.canonical_bytes(), before, "a refused act changes nothing");
}

#[test]
fn a_battle_that_ends_runs_the_end_rule_and_removes_its_record_and_stream() {
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill);
    s.battle_rules_mut()
        .register_end(COMBAT_END, end_reports_winner);
    let (a, d, battle) = attack(&mut s);
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        hooks(&out),
        vec![COMBAT_END.to_string(), "test.end.1".to_string()]
    );
    assert!(s.battles.get(&battle).is_none(), "the record is removed");
    assert!(s
        .rng
        .get(&StreamKey {
            name: COMBAT_STREAM.into(),
            key: u64::from(battle.0),
        })
        .is_none());
    assert!(!battle::engaged(&s, UnitId(a)));
    assert_eq!(
        act(&mut s, 0, battle, Act::Done { unit: a }),
        Err(Reject::UnknownBattle(battle.0)),
        "an ended battle takes no more acts"
    );
}

#[test]
fn when_both_sides_fall_the_defender_wins() {
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill_both);
    s.battle_rules_mut()
        .register_end(COMBAT_END, end_reports_winner);
    let (a, d, battle) = attack(&mut s);
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(hooks(&out).last().map(String::as_str), Some("test.end.0"));
}

#[test]
fn a_stack_with_no_figures_at_the_start_still_fights_with_one_figure() {
    let mut s = game();
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    set(&mut s, a, battle::FIGURES_KEY, 0);
    let out = run(
        &mut s,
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
        .unwrap();
    let c = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
    assert_eq!(
        c.figures, 1,
        "an empty stack would leave its side with no one to act"
    );
    assert!(s
        .battles
        .get(&battle)
        .unwrap()
        .combatants
        .contains_key(&UnitId(d)));
}

#[test]
fn two_unseated_sides_fight_to_an_end_without_looping() {
    // T-809a: guardians (side 0) and a neutral attacker (side 1) both run the neutral AI.
    use mysteries_core::state::{BattleKind, Components, Unit};
    use mysteries_core::tx::transact;
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill);
    s.battle_rules_mut()
        .register_end(COMBAT_END, end_reports_winner);
    let unit = |x| Unit {
        x,
        y: 5,
        c: Components::new(),
        owner: None,
        moves_left: 0,
    };
    let (events, _) = transact(&mut s, |tx| {
        let a = tx.create_unit(unit(5));
        let b = tx.create_unit(unit(5));
        battle::start(
            tx,
            t(5, 5),
            BattleKind::Field,
            (None, vec![a]),
            (None, vec![b]),
        )
    })
    .unwrap();
    assert!(
        hooks_of(&events).iter().any(|h| h.starts_with("test.end.")),
        "the battle ended through the end rule"
    );
    assert!(s.battles.iter().next().is_none(), "no battle is left");
}

fn hooks_of(events: &[(EventKind, Visibility)]) -> Vec<String> {
    events
        .iter()
        .filter_map(|(k, _)| match k {
            EventKind::HookRaised { hook } => Some(hook.clone()),
            _ => None,
        })
        .collect()
}

fn kill_attacker(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    _target: UnitId,
) -> Result<(), Reject> {
    let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
    combatants.remove(&attacker);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

#[test]
fn when_last_unit_to_act_dies_on_its_own_turn_the_turn_passes() {
    let mut s = game();
    s.battle_rules_mut()
        .register_melee(MELEE_RULE, kill_attacker);
    s.battle_rules_mut()
        .register_end(COMBAT_END, end_reports_winner);
    let a = spawn(&mut s, 0, 3, 5);
    let d1 = spawn(&mut s, 1, 5, 5);
    let d2 = spawn(&mut s, 1, 5, 5);
    let out = run(
        &mut s,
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
        .unwrap();
    // Turn 1: defenders pass, attacker closes in and ends turn.
    act(&mut s, 1, battle, Act::Done { unit: d1 }).unwrap();
    act(&mut s, 1, battle, Act::Done { unit: d2 }).unwrap();
    let d2_at = s.battles.get(&battle).unwrap().combatants[&UnitId(d2)].at;
    let a_at = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].at;
    let mut path = vec![a_at];
    let mut cur = a_at;
    while cur.x != d2_at.x || cur.y != d2_at.y + 1 {
        if cur.x < d2_at.x {
            cur.x += 1;
        } else if cur.x > d2_at.x {
            cur.x -= 1;
        }
        if cur.y > d2_at.y + 1 {
            cur.y -= 1;
        } else if cur.y < d2_at.y + 1 {
            cur.y += 1;
        }
        path.push(cur);
    }
    act(&mut s, 0, battle, Act::Move { unit: a, path }).unwrap();
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    // Turn 2: d1 finishes, then d2 strikes a and dies on counter-attack.
    act(&mut s, 1, battle, Act::Done { unit: d1 }).unwrap();
    act(
        &mut s,
        1,
        battle,
        Act::Melee {
            unit: d2,
            target: a,
        },
    )
    .unwrap();
    let b = s.battles.get(&battle).expect("battle still open");
    assert_eq!(b.active, 1, "turn must pass to side 1 when d2 dies");
    assert!(!b.combatants.contains_key(&UnitId(d2)));
    assert!(b.combatants[&UnitId(d1)].done);
}

#[test]
fn victorious_attacker_advances_onto_target_and_reveals_fog() {
    // Regression for A-044: winning an overland field battle advances the surviving attacker
    // stack onto the target tile and stamps vision from there.
    let mut s = game();
    s.battle_rules_mut()
        .register_end(COMBAT_END, end_reports_winner);
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    // Tile (7,5) is 2 tiles east of (5,5) and 4 tiles east of (3,5): unseen before advancing,
    // visible once the survivor advances onto (5,5) (vision radius >= 2).
    let far_idx = s.map.index(t(7, 5)).unwrap();
    assert_eq!(
        s.map
            .fog(mysteries_map::FogLayer::Explored, 0, far_idx)
            .unwrap_or(0),
        0
    );

    let out = run(
        &mut s,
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
        .unwrap();
    // Defender flees -> attacker (side 1) wins and advances onto (5, 5).
    s.battle_rules_mut().register_retreat(
        mysteries_core::battle::RETREAT_RULE,
        |tx, b_id, side| {
            let units = tx.state().battles.get(&b_id).unwrap().sides[usize::from(side)]
                .units
                .clone();
            for u in units {
                tx.remove::<mysteries_core::state::Unit>(&u);
            }
            Ok(())
        },
    );
    act(&mut s, 1, battle, Act::Flee { unit: d }).unwrap();

    let survivor = s.units.get(&UnitId(a)).expect("attacker survived");
    assert_eq!(
        (survivor.x, survivor.y),
        (5, 5),
        "survivor advanced onto target"
    );
    assert_ne!(
        s.map
            .fog(mysteries_map::FogLayer::Explored, 0, far_idx)
            .unwrap_or(0),
        0,
        "fog around target tile must be revealed after advancing"
    );

    // When the attacker flees, surviving attackers do NOT advance onto the target tile.
    let a2 = spawn(&mut s, 0, 10, 5);
    let d2 = spawn(&mut s, 1, 11, 5);
    let out2 = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a2],
            path: vec![t(10, 5), t(11, 5)],
        },
    )
    .unwrap();
    let battle2 = out2
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .unwrap();
    act(&mut s, 1, battle2, Act::Done { unit: d2 }).unwrap();
    s.battle_rules_mut()
        .register_retreat(mysteries_core::battle::RETREAT_RULE, |_tx, _b_id, _side| {
            Ok(())
        });
    act(&mut s, 0, battle2, Act::Flee { unit: a2 }).unwrap();
    let retreated = s
        .units
        .get(&UnitId(a2))
        .expect("retreated attacker survived");
    assert_eq!(
        (retreated.x, retreated.y),
        (10, 5),
        "fleeing attacker stays on origin tile"
    );
}
