//! Conquest of cities (T-072; CTY-18, CMB-31, ECO-14, AT-CTY-15). Test content only: the numbers
//! come from a test ruleset, not from the reference tabs.

use crate::common::{hooks, kill, run, spawn, t, two_seat_game, wizard};
use mysteries_combat::{Act, Cell};
use mysteries_core::battle::{self, COMBAT_END, MELEE_RULE};
use mysteries_core::conquest;
use mysteries_core::conquest::{is_banished, is_eliminated, CITY_LOST_HOOK, FORTRESS_LOST_HOOK};
use mysteries_core::options::{OptionValue, RAZE_CITY};
use mysteries_core::ruleset::{Build, CityKeys, ConquestRules, Ruleset};
use mysteries_core::state::BUILD;
use mysteries_core::state::{
    BattleKind, City, CityWriter, Components, UnitWriter, WizardWriter, OWNER,
};
use mysteries_core::tx::{transact, Tx};
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Outcome, Reject, Visibility};
use mysteries_map::path::CostTable;
use mysteries_map::TileRef;
use mysteries_std::ids::{BattleId, CityId, UnitId, WizardId};
use mysteries_std::value::Value;

const POP: &str = "test:city/population";
const BUILDINGS: &str = "test:city/buildings";
const FORTRESS: &str = "test:city/fortress";
const HALL: &str = "test:building/hall";
const SUMMON: &str = "test:unit/summoned";
const RETURN: &str = "test:spell/return";
// Recorded with seed 7: 9 citizen rolls at 50 percent (damage 20 with the attacker won bonus), 3 building rolls at 30 percent.
const EXPECT_POP: i64 = 7;
const EXPECT_HALLS: usize = 2;

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, 0, 2);
    let mut builds = std::collections::BTreeMap::new();
    builds.insert(
        HALL.to_string(),
        Build {
            cost: 50,
            ..Default::default()
        },
    );
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        builds,
        city_keys: CityKeys {
            population: POP.into(),
            buildings: BUILDINGS.into(),
            ..Default::default()
        },
        conquest: Some(ConquestRules {
            // Hamlet 1, Village 2, Town 3, City 4, Capital 5.
            size_floors: vec![1, 5, 9, 13, 17],
            occupy_fame: vec![0, 0, 1, 2, 3],
            raze_divisor: 10,
            fortress_key: FORTRESS.into(),
            raze_tenth: [HALL.to_string()].into_iter().collect(),
            reset_build: String::new(),
            summon_key: SUMMON.into(),
            return_spells: [RETURN.to_string()].into_iter().collect(),
        }),
        ..Default::default()
    }
}

/// Two seats with a wizard each (wizard of seat 0 and of seat 1), on a 60 × 40 map.
fn game() -> GameState {
    two_seat_game(ruleset())
}

fn moves(s: &mut GameState, seat: u32, unit: u32, path: &[TileRef]) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitMove {
            units: vec![unit],
            path: path.to_vec(),
        },
    )
}

/// A city of `population` owned by `owner`, with `buildings` in it. Returns its ID.
fn city(
    s: &mut GameState,
    owner: WizardId,
    at: TileRef,
    population: i64,
    buildings: &[&str],
) -> u32 {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
    c.insert(POP.into(), Value::Int(population));
    c.insert(
        BUILDINGS.into(),
        Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
    );
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City {
            x: at.x,
            y: at.y,
            c,
        }))
    })
    .unwrap();
    id
}

fn set_wizard(s: &mut GameState, wizard: WizardId, fame: i64, gold: i64) {
    transact(s, |tx| {
        let mut writer = WizardWriter::new(tx, wizard);
        writer.set_fame(fame);
        writer.set_gold(gold);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn set_raze(s: &mut GameState, seat: u32, on: bool) {
    let wizard = wizard(s, seat).0;
    run(
        s,
        seat,
        Command::SetOption {
            wizard,
            option: RAZE_CITY.into(),
            value: OptionValue::Bool(on),
        },
    )
    .unwrap();
}

fn gold(s: &GameState, wizard: WizardId) -> i64 {
    s.wizards.get(&wizard).unwrap().gold
}

fn fame(s: &GameState, wizard: WizardId) -> i64 {
    s.wizards.get(&wizard).unwrap().fame
}

fn owner(s: &GameState, city: u32) -> Option<Value> {
    s.cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(OWNER).cloned())
}

fn decision_of(out: &Outcome) -> u32 {
    out.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::DecisionRequired { decision, .. } => Some(decision),
            _ => None,
        })
        .expect("a decision was asked")
}

/// The `(razed, gold)` of the capture the outcome reports, if any.
fn captured(out: &Outcome) -> Option<(bool, i64)> {
    out.events.iter().find_map(|e| match e.kind {
        EventKind::CityCaptured { razed, gold, .. } => Some((razed, gold)),
        _ => None,
    })
}

/// The attacker's approach: seat 0's unit at (1,1), walking along row 1 to the city at (3,1).
fn approach() -> Vec<TileRef> {
    vec![t(1, 1), t(2, 1), t(3, 1)]
}

/// Seat 1's wizard owns the target at (3,1), size 3 (a hamlet), and a second city of 6 citizens,
/// so its empire holds 9 citizens and it has `gold`. Seat 0's attacker stands at (1,1).
fn empty_city_setup(s: &mut GameState, gold: i64) -> (u32, u32) {
    let w1 = wizard(s, 1);
    city(s, w1, t(9, 9), 6, &[]);
    let target = city(s, w1, t(3, 1), 3, &[]);
    set_wizard(s, w1, 0, gold);
    let unit = spawn(s, 0, 1, 1);
    (unit, target)
}

#[test]
fn an_empty_enemy_city_is_occupied_with_its_gold_share_and_no_battle() {
    let mut s = game();
    set_raze(&mut s, 0, false);
    let (unit, target) = empty_city_setup(&mut s, 90);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));

    assert_eq!(
        captured(&out),
        Some((false, 30)),
        "90 gold × 3 of 9 citizens"
    );
    assert!(
        out.events
            .iter()
            .all(|e| !matches!(e.kind, EventKind::BattleStarted { .. })),
        "CMB-31: no battle record"
    );
    assert!(s.battles.is_empty());
    assert_eq!(owner(&s, target), Some(Value::Int(i64::from(w0.0))));
    assert_eq!(gold(&s, w0), 30);
    assert_eq!(gold(&s, w1), 60);
    let row = s.units.get(&UnitId(unit)).unwrap();
    assert!(row.c.is_empty(), "no experience component for a capture");
    assert!(hooks(&out).is_empty(), "a hamlet is no fortress");
}

#[test]
fn with_raze_on_a_decision_waits_and_razing_removes_the_city_and_costs_fame() {
    let mut s = game();
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    set_wizard(&mut s, w0, 5, 0);
    let (unit, target) = empty_city_setup(&mut s, 90);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let decision = decision_of(&out);
    assert_eq!(captured(&out), None, "the city waits for the answer");
    assert_eq!(owner(&s, target), Some(Value::Int(i64::from(w1.0))));

    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "raze".into(),
        },
    )
    .unwrap();
    // Razing pays the owner's gold share as well (standard, T-072a); no buildings, so no tenth.
    assert_eq!(captured(&out), Some((true, 30)));
    assert!(
        s.cities.get(&CityId(target)).is_none(),
        "the city is removed"
    );
    assert_eq!(
        fame(&s, w0),
        4,
        "razing costs the attacker fame by the size (1)"
    );
    assert_eq!(
        fame(&s, w1),
        0,
        "the owner's fame loss never goes below zero"
    );
}

#[test]
fn razing_pays_a_tenth_of_each_building_cost() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let w0 = wizard(&s, 0);
    city(&mut s, w1, t(9, 9), 6, &[]);
    city(&mut s, w1, t(3, 1), 3, &[HALL]);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let decision = decision_of(&out);
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "raze".into(),
        },
    )
    .unwrap();
    assert_eq!(
        captured(&out),
        Some((true, 5)),
        "a hall costs 50; a tenth of it"
    );
    assert_eq!(gold(&s, w0), 5);
}

#[test]
fn occupying_a_town_takes_the_owners_whole_treasury_and_gains_fame() {
    let mut s = game();
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    set_wizard(&mut s, w1, 0, 40);
    // A town of 9 citizens: its share is the owner's whole gold, as it holds the whole empire.
    let target = city(&mut s, w1, t(3, 1), 9, &[]);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let decision = decision_of(&out);
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "occupy".into(),
        },
    )
    .unwrap();
    assert_eq!(captured(&out), Some((false, 40)));
    assert_eq!(owner(&s, target), Some(Value::Int(i64::from(w0.0))));
    assert_eq!(fame(&s, w0), 1, "a town-size occupation gains 1 fame");
    assert_eq!(gold(&s, w1), 0);
}

#[test]
fn a_fortress_falling_raises_the_fortress_hook() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    // The owner has one city, so losing it also raises the banishment hook (standard, T-072a).
    assert_eq!(
        hooks(&out),
        vec![FORTRESS_LOST_HOOK.to_string(), CITY_LOST_HOOK.to_string()]
    );
}

#[test]
fn a_stack_cannot_pass_through_an_enemy_city() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    city(&mut s, w1, t(3, 1), 3, &[]);
    let unit = spawn(&mut s, 0, 1, 1);
    let path = vec![t(1, 1), t(2, 1), t(3, 1), t(4, 1)];
    assert_eq!(
        moves(&mut s, 0, unit, &path).map(|_| ()),
        Err(Reject::EnemyOnPath(2))
    );
}

#[test]
fn a_stack_entering_a_defended_city_starts_a_city_battle() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    city(&mut s, w1, t(3, 1), 3, &[]);
    let defender = spawn(&mut s, 1, 3, 1);
    let attacker = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, attacker, &approach()).unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("AT-UNT-08: a stack entering an enemy city starts combat");
    assert_eq!(s.battles.get(&battle).unwrap().kind, BattleKind::City);
    assert!(battle::engaged(&s, UnitId(defender)));
    assert_eq!(captured(&out), None, "no capture while defenders stand");
}

/// Test end rule: writes nothing, so the conquest is the only effect.
fn end_quietly(
    _tx: &mut Tx,
    _battle: BattleId,
    _winner: u8,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    Ok(Vec::new())
}

#[test]
fn a_city_battle_won_by_the_attacker_takes_the_city() {
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    set_raze(&mut s, 0, false);
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    let defender = spawn(&mut s, 1, 3, 1);
    let attacker = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, attacker, &approach()).unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .unwrap();
    // The defender passes; the attacker walks next to its slot and strikes it down.
    run(
        &mut s,
        1,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Done { unit: defender },
        },
    )
    .unwrap();
    let path: Vec<Cell> = (1..=21u8).rev().map(|y| Cell { x: 8, y }).collect();
    run(
        &mut s,
        0,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Move {
                unit: attacker,
                path,
            },
        },
    )
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Melee {
                unit: attacker,
                target: defender,
            },
        },
    )
    .unwrap();
    assert!(
        captured(&out).is_some(),
        "the won city battle takes the city"
    );
    assert_eq!(owner(&s, target), Some(Value::Int(i64::from(w0.0)))); // The surviving attacker moves onto the city's square (standard, T-072a, design).
    let moved = s.units.get(&UnitId(attacker)).map(|u| (u.x, u.y));
    assert_eq!(moved, Some((3, 1)));
}

#[test]
fn a_refused_capture_changes_nothing() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    // Without conquest rules no city can be taken: the move is refused and nothing changes.
    s.ruleset_mut().conquest = None;
    let unit = spawn(&mut s, 0, 1, 1);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, unit, &approach()).map(|_| ()),
        Err(Reject::NoRules)
    );
    assert_eq!(s.hash(), before);
    assert_eq!(owner(&s, target), Some(Value::Int(i64::from(w1.0))));
}

#[test]
fn the_raze_setting_defaults_on() {
    let s = game();
    let w0 = wizard(&s, 0);
    assert_eq!(
        s.wizards.get(&w0).unwrap().options.get(RAZE_CITY),
        Some(&OptionValue::Bool(true))
    );
}

#[test]
fn an_outpost_is_destroyed_by_an_attacker_walking_in() {
    let mut s = game();
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    set_wizard(&mut s, w0, 5, 0);
    set_raze(&mut s, 0, false);
    let outpost = city(&mut s, w1, t(3, 1), 0, &[]);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert_eq!(captured(&out), Some((true, 0)), "an outpost is destroyed");
    assert!(s.cities.get(&CityId(outpost)).is_none());
    assert_eq!(fame(&s, w0), 5, "size 0 changes no fame");
}

#[test]
fn an_occupied_city_is_set_to_the_reset_build_with_no_stock() {
    let mut s = game();
    s.ruleset_mut().conquest.as_mut().unwrap().reset_build = "test:build/trade".into();
    set_raze(&mut s, 0, false);
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(BUILD.into(), Value::Text(HALL.into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let unit = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, unit, &approach()).unwrap();
    let row = s.cities.get(&CityId(target)).unwrap();
    assert_eq!(
        row.c.get(BUILD),
        Some(&Value::Text("test:build/trade".into())),
        "the captured city builds Trade Goods"
    );
}

#[test]
fn an_occupied_city_clears_stock_and_sets_farmers_to_minimum() {
    let mut s = game();
    s.ruleset_mut().city_keys.stock = "test:city/stock".into();
    s.ruleset_mut().city_keys.farmers = "test:city/farmers".into();
    s.city_rules_mut()
        .set_farmers_minimum(std::sync::Arc::new(|_, _| 3));
    set_raze(&mut s, 0, false);
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 4, &[]);
    let stock_key = s.ruleset().city_keys.stock.clone();
    let farmers_key = s.ruleset().city_keys.farmers.clone();
    transact(&mut s, |tx| {
        let mut cw = CityWriter::new(tx, CityId(target));
        cw.set_component(stock_key.clone(), Value::Int(250));
        cw.set_component(farmers_key.clone(), Value::Int(0));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let unit = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, unit, &approach()).unwrap();
    let row = s.cities.get(&CityId(target)).unwrap();
    assert_eq!(row.c.get(&stock_key), Some(&Value::Int(0)));
    assert_eq!(row.c.get(&farmers_key), Some(&Value::Int(3)));
}

#[test]
fn a_city_battle_loses_citizens_and_buildings_by_its_damage_with_a_fixed_seed() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 10, &[HALL, HALL, HALL]);
    let before = s.cities.get(&CityId(target)).unwrap().clone();
    assert_eq!(before.c.get(POP), Some(&Value::Int(10)));
    let destroyed = transact(&mut s, |tx| {
        conquest::add_damage(tx, CityId(target), 20);
        let damage = conquest::take_damage(tx, CityId(target));
        conquest::battle_losses(tx, CityId(target), damage, conquest::Victor::Player)
    })
    .unwrap()
    .0;
    assert!(!destroyed);
    let row = s.cities.get(&CityId(target)).unwrap();
    let pop = match row.c.get(POP) {
        Some(Value::Int(n)) => *n,
        other => panic!("population {other:?}"),
    };
    let halls = match row.c.get(BUILDINGS) {
        Some(Value::List(items)) => items.len(),
        other => panic!("buildings {other:?}"),
    };
    assert_eq!((pop, halls), (EXPECT_POP, EXPECT_HALLS));
    assert!(
        !row.c.contains_key(conquest::DAMAGE_KEY),
        "the counter is cleared"
    );
}

#[test]
fn the_city_area_is_x_five_to_eight_and_y_ten_to_thirteen() {
    assert!(conquest::in_city_area(5, 10));
    assert!(conquest::in_city_area(8, 13));
    assert!(!conquest::in_city_area(4, 10));
    assert!(!conquest::in_city_area(9, 13));
    assert!(!conquest::in_city_area(5, 14));
}

/// The chance a citizen or building roll is made against, from the labelled terms (T-148).
fn chance_of(terms: &[conquest::LossTerm]) -> i64 {
    conquest::loss_chance(terms, 1000)
}

#[test]
fn the_rampage_bonus_is_on_only_for_a_fantastic_neutral_winner() {
    use conquest::{citizen_loss_terms, Victor, TERM_RAMPAGE};
    let on = citizen_loss_terms(20, Victor::Neutral { rampage: true });
    let off = citizen_loss_terms(20, Victor::Neutral { rampage: false });
    assert!(on.iter().any(|t| t.label == TERM_RAMPAGE && t.points == 50));
    assert!(!off.iter().any(|t| t.label == TERM_RAMPAGE));
    assert_eq!(chance_of(&on), 90);
    assert_eq!(
        chance_of(&off),
        40,
        "a raider's win adds nothing to citizens (standard 667)"
    );
    assert_eq!(conquest::loss_chance(&on, 50), 50, "citizens cap at 50");
}

#[test]
fn a_neutral_win_adds_fifty_to_buildings_and_not_the_attacker_bonus() {
    use conquest::{building_loss_terms, Victor, TERM_ATTACKER_WON, TERM_NEUTRAL_WON};
    let neutral = building_loss_terms(20, Victor::Neutral { rampage: false });
    assert!(neutral
        .iter()
        .any(|t| t.label == TERM_NEUTRAL_WON && t.points == 50));
    assert!(!neutral.iter().any(|t| t.label == TERM_ATTACKER_WON));
    assert_eq!(conquest::loss_chance(&neutral, 75), 70);
    let player = building_loss_terms(20, Victor::Player);
    assert_eq!(conquest::loss_chance(&player, 75), 30);
    let defender = building_loss_terms(20, Victor::Defender);
    assert_eq!(conquest::loss_chance(&defender, 75), 20);
    assert_eq!(conquest::loss_chance(&neutral, 75).min(75), 70);
    let big = building_loss_terms(60, Victor::Neutral { rampage: false });
    assert_eq!(conquest::loss_chance(&big, 75), 75, "buildings cap at 75");
}

#[test]
fn a_building_a_standing_building_needs_is_kept_and_the_rest_go() {
    let hall = String::from("test:building/hall");
    let smithy = String::from("test:building/smithy");
    let listed = vec![hall.clone(), smithy.clone()];
    let needs =
        |by: &str, building: &str| by == "test:building/smithy" && building == "test:building/hall";
    // Both rolled to go: the smithy goes, so the hall, needed by it, is removed only after it goes.
    // The hall is tried first and is kept while the smithy still stands.
    let kept = conquest::surviving_buildings(&listed, &[1, 1], 100, needs);
    assert_eq!(
        kept,
        vec![hall.clone()],
        "the hall is kept, the smithy is gone"
    );
    // Without the smithy the hall goes.
    let alone = conquest::surviving_buildings(std::slice::from_ref(&hall), &[1], 100, needs);
    assert!(alone.is_empty(), "with no dependant the hall is removed");
    // A roll above the chance keeps everything.
    let none = conquest::surviving_buildings(&listed, &[100, 100], 50, needs);
    assert_eq!(none, listed);
}

#[test]
fn a_fortress_falling_banishes_an_owner_with_another_city() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    city(&mut s, w1, t(9, 9), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, unit, &approach()).unwrap();
    // AT-CTY-16 and AT-DIP-10: the fortress is destroyed and its owner is banished, not eliminated.
    assert!(!s
        .cities
        .get(&CityId(target))
        .unwrap()
        .c
        .contains_key(FORTRESS));
    assert!(is_banished(&s, w1));
    assert!(!is_eliminated(&s, w1));
    assert_eq!(
        s.wizards.get(&w1).and_then(|w| w.casting.as_deref()),
        Some(RETURN),
        "banished wizard should immediately have the return spell queued"
    );
}

#[test]
fn a_wizard_losing_its_last_city_is_eliminated_and_its_summons_vanish() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let summon = spawn(&mut s, 1, 6, 6);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, UnitId(summon)).set_component(SUMMON.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, unit, &approach()).unwrap();
    // AT-CTY-16 and AT-DIP-10: no city left means eliminated, and the summons go with it.
    assert!(is_eliminated(&s, w1));
    assert!(!is_banished(&s, w1));
    assert!(
        s.units.get(&UnitId(summon)).is_none(),
        "the summon is removed"
    );
}

/// AT-DIP-11 (mechanic form): a fortress conquest by a human against an AI victim with 400 mana
/// and 300 gold. The conqueror gains half of each reserve, up to two of the victim's spells it
/// lacks, and 5 fame. Test content only; the numbers are the test ruleset's.
#[test]
fn a_fortress_conqueror_loots_mana_gold_spells_and_fame() {
    let mut rules = ruleset();
    rules.loot = Some(mysteries_core::ruleset::LootRules {
        mana_share_pct: 50,
        gold_share_pct: 50,
        spells_max: 2,
        fame: 5,
    });
    let mut s = two_seat_game(rules);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);
    // The victim is an AI: its spells can be looted (DIP-10).
    transact(&mut s, |tx| {
        let mut writer = WizardWriter::new(tx, w1);
        writer.set_rule_profile(mysteries_core::state::RuleProfile::Ai);
        writer.set_mana(400);
        writer.set_known(
            ["test:spell/a", "test:spell/b", "test:spell/c"]
                .iter()
                .map(|s| s.to_string())
                .collect(),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    transact(&mut s, |tx| {
        let mut writer = WizardWriter::new(tx, w0);
        writer.set_known(["test:spell/a".to_string()].into_iter().collect());
        writer.set_learnable(
            ["test:spell/a", "test:spell/b", "test:spell/c"]
                .iter()
                .map(|s| s.to_string())
                .collect(),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_wizard(&mut s, w1, 0, 300);
    set_wizard(&mut s, w0, 0, 0);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    city(&mut s, w1, t(9, 9), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    // The city's own share plus fortress loot: 150 loot + 150 share = 300.
    let gold = captured(&out).expect("the city was captured").1;
    assert_eq!(gold, 300);
    let conqueror = &s.wizards.get(&w0).unwrap();
    assert_eq!(conqueror.mana, 200, "half the victim's 400 mana");
    assert_eq!(conqueror.gold, gold, "reported gold matches gained gold");
    assert_eq!(conqueror.fame, 5, "the loot fame");
    let learned: Vec<&String> = conqueror
        .known
        .iter()
        .filter(|s| s.as_str() != "test:spell/a")
        .collect();
    assert_eq!(learned.len(), 2, "at most two spells, both it lacked");
    assert!(learned
        .iter()
        .all(|s| s.as_str() == "test:spell/b" || s.as_str() == "test:spell/c"));
}

/// AT-CTY-15 (CTY-18): with the defenders beaten, occupying gains the gold share and keeps the city;
/// razing (from the same setup) removes the city and costs fame.
#[test]
fn at_cty_15_occupy_gains_the_gold_share_and_raze_removes_the_city_and_costs_fame() {
    let mut s = game();
    set_raze(&mut s, 0, false);
    let (unit, target) = empty_city_setup(&mut s, 90);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert_eq!(
        captured(&out),
        Some((false, 30)),
        "occupied with a gold share"
    );
    assert!(s.cities.get(&CityId(target)).is_some(), "the city stays");

    let mut s = game();
    let w0 = wizard(&s, 0);
    set_wizard(&mut s, w0, 5, 0);
    let (unit, target) = empty_city_setup(&mut s, 90);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let decision = decision_of(&out);
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "raze".into(),
        },
    )
    .unwrap();
    assert_eq!(captured(&out), Some((true, 30)));
    assert!(s.cities.get(&CityId(target)).is_none(), "razed");
    assert_eq!(fame(&s, w0), 4, "razing costs fame");
}
/// DIP-10: a conqueror of a human victim's fortress takes up to the maximum spells.
#[test]
fn conqueror_loots_spells_from_human_victim() {
    let mut rules = ruleset();
    rules.loot = Some(mysteries_core::ruleset::LootRules {
        mana_share_pct: 50,
        gold_share_pct: 50,
        spells_max: 2,
        fame: 5,
    });
    let mut s = two_seat_game(rules);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);
    let all = || {
        ["test:spell/a", "test:spell/b", "test:spell/c"]
            .iter()
            .map(|s| s.to_string())
    };
    transact(&mut s, |tx| {
        let mut victim = WizardWriter::new(tx, w1);
        victim.set_mana(400);
        victim.set_known(all().collect());
        let mut thief = WizardWriter::new(tx, w0);
        thief.set_known(["test:spell/a".to_string()].into_iter().collect());
        thief.set_learnable(all().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_wizard(&mut s, w1, 0, 300);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    city(&mut s, w1, t(9, 9), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, unit, &approach()).unwrap();
    let conqueror = s.wizards.get(&w0).unwrap();
    assert_eq!(conqueror.mana, 200, "mana is looted from a human");
    assert_eq!(conqueror.known.len(), 3);
}

/// CTY-18: a captured city loses both the old owner's enchantments and the conqueror's own curses;
/// a third wizard's enchantment is never touched.
#[test]
fn capture_removes_old_owners_and_conquerors_enchantments() {
    use mysteries_core::state::{Enchantment, TargetRef};
    let mut s = game();
    set_raze(&mut s, 0, false);
    let (unit, target) = empty_city_setup(&mut s, 90);
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    let third = WizardId(w1.0 + 7);
    let enchant = |caster: WizardId, record: &str| Enchantment {
        target: TargetRef::City(CityId(target)),
        caster,
        record: record.into(),
        upkeep: 1,
        cost: 10,
    };
    transact(&mut s, |tx| {
        tx.create_enchantment(enchant(w1, "test:spell/blessing"));
        tx.create_enchantment(enchant(w0, "test:spell/famine"));
        tx.create_enchantment(enchant(third, "test:spell/other"));
        Ok::<(), Reject>(())
    })
    .unwrap();
    moves(&mut s, 0, unit, &approach()).unwrap();
    let left: Vec<String> = s
        .enchantments
        .iter()
        .map(|(_, e)| e.record.clone())
        .collect();
    assert_eq!(left, vec!["test:spell/other".to_string()]);
}

#[test]
fn winning_field_battle_and_advancing_reveals_fog_around_target_tile() {
    let mut s = game();
    s.battle_rules_mut().register_melee(MELEE_RULE, kill);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    let defender = spawn(&mut s, 1, 3, 1);
    let attacker = spawn(&mut s, 0, 1, 1);
    let far_tile = t(4, 1);
    let far_idx = s.map.index(far_tile).unwrap();
    assert_eq!(
        s.map
            .fog(mysteries_map::FogLayer::Explored, 0, far_idx)
            .unwrap(),
        0,
        "tile beyond the defender starts unexplored"
    );

    let out = moves(&mut s, 0, attacker, &approach()).unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .unwrap();
    run(
        &mut s,
        1,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Done { unit: defender },
        },
    )
    .unwrap();
    let path: Vec<Cell> = (1..=21u8).rev().map(|y| Cell { x: 8, y }).collect();
    run(
        &mut s,
        0,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Move {
                unit: attacker,
                path,
            },
        },
    )
    .unwrap();
    run(
        &mut s,
        0,
        Command::BattleAct {
            battle: battle.0,
            act: Act::Melee {
                unit: attacker,
                target: defender,
            },
        },
    )
    .unwrap();

    assert_eq!(
        s.units.get(&UnitId(attacker)).map(|u| (u.x, u.y)),
        Some((3, 1))
    );
    assert_eq!(
        s.map
            .fog(mysteries_map::FogLayer::Explored, 0, far_idx)
            .unwrap(),
        1,
        "advancing onto the battle tile stamps vision around it"
    );
}

#[test]
fn capturing_only_capital_does_not_pay_more_gold_than_loser_had() {
    let mut rules = ruleset();
    rules.loot = Some(mysteries_core::ruleset::LootRules {
        mana_share_pct: 50,
        gold_share_pct: 50,
        spells_max: 2,
        fame: 5,
    });
    let mut s = two_seat_game(rules);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);
    set_wizard(&mut s, w1, 0, 75);
    set_wizard(&mut s, w0, 0, 29);
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, false);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    let reported = captured(&out).expect("the city was captured").1;
    assert_eq!(reported, 75);
    assert_eq!(s.wizards.get(&w0).unwrap().gold, 29 + 75);
    assert_eq!(s.wizards.get(&w1).unwrap().gold, 0);
}

#[test]
fn empty_enemy_city_capture_is_refused_while_wizard_is_engaged() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    city(&mut s, w1, t(3, 1), 3, &[]);
    // Seat 0 has another battle already open elsewhere.
    let a = spawn(&mut s, 0, 10, 10);
    let b = spawn(&mut s, 1, 12, 10);
    let _ = (a, b);
    let battle_unit = spawn(&mut s, 0, 10, 10);
    let enemy_unit = spawn(&mut s, 1, 11, 10);
    let _ = enemy_unit;
    moves(&mut s, 0, battle_unit, &[t(10, 10), t(11, 10)]).unwrap();
    assert!(!s.battles.is_empty());

    // Moving into an empty enemy city while engaged must be refused with Engaged.
    let cap_unit = spawn(&mut s, 0, 1, 1);
    let err = moves(&mut s, 0, cap_unit, &approach()).unwrap_err();
    assert_eq!(err, Reject::Engaged(cap_unit));
}

#[test]
fn resigning_during_a_siege_pays_fortress_loot_when_conquest_is_decided() {
    let mut rules = ruleset();
    rules.loot = Some(mysteries_core::ruleset::LootRules {
        mana_share_pct: 50,
        gold_share_pct: 50,
        spells_max: 2,
        fame: 5,
    });
    let mut s = two_seat_game(rules);
    s.battle_rules_mut().register_end(COMBAT_END, end_quietly);
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);
    // Add a third active wizard so resigning seat 1 does not immediately end the game.
    let seat_template = s.seats.get(&mysteries_std::ids::SeatId(0)).unwrap().clone();
    let mut w2_template = s.wizards.get(&w0).unwrap().clone();
    w2_template.seat = mysteries_std::ids::SeatId(2);
    transact(&mut s, |tx| {
        tx.insert(mysteries_std::ids::SeatId(2), seat_template);
        tx.insert(WizardId(3), w2_template);
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_wizard(&mut s, w1, 0, 76);
    set_wizard(&mut s, w0, 0, 33);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w1).set_mana(36);
        WizardWriter::new(tx, w0).set_mana(36);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let target = city(&mut s, w1, t(3, 1), 3, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_raze(&mut s, 0, true);
    let _defender = spawn(&mut s, 1, 3, 1);
    let attacker = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, attacker, &approach()).unwrap();
    assert_eq!(s.battles.len(), 1);

    // Seat 1 resigns while the siege is open.
    run(&mut s, 1, Command::Resign).unwrap();
    let decision = s
        .decisions
        .iter()
        .find(|(_, d)| d.kind == conquest::CONQUEST_KIND)
        .map(|(id, _)| id.0)
        .expect("conquest decision opened");

    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "occupy".into(),
        },
    )
    .unwrap();
    // Fortress loot: half of 36 mana = 18, half of 76 gold + remaining city share = 76 gold, +5 fame.
    assert_eq!(captured(&out), Some((false, 76)));
    assert_eq!(s.wizards.get(&w0).unwrap().mana, 36 + 18);
    assert_eq!(s.wizards.get(&w1).unwrap().mana, 18);
    assert_eq!(s.wizards.get(&w0).unwrap().gold, 33 + 76);
    assert_eq!(s.wizards.get(&w1).unwrap().gold, 0);
    assert_eq!(fame(&s, w0), 5);
}

#[test]
fn defeated_wizard_loses_node_ownership_and_cancels_casting() {
    let mut s = two_seat_game(ruleset());
    let w1 = wizard(&s, 1);
    let node_id = mysteries_std::ids::SiteId(99);
    let mut node_c = Components::new();
    node_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
    node_c.insert(
        mysteries_core::node::MELDER.into(),
        Value::Text("core:unit/magic-spirit".into()),
    );
    transact(&mut s, |tx| {
        tx.insert(
            node_id,
            mysteries_core::state::Site {
                plane: 0,
                x: 2,
                y: 2,
                portal_to: None,
                c: node_c,
            },
        );
        let mut writer = WizardWriter::new(tx, w1);
        writer.set_casting(Some("core:spell/rite-of-recall".into()));
        writer.set_cast_spent(250);
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Seat 1 resigns (triggering defeat).
    run(&mut s, 1, Command::Resign).unwrap();

    let node = s.sites.get(&node_id).unwrap();
    assert!(
        !node.c.contains_key(OWNER),
        "defeated wizard must lose node ownership"
    );
    assert!(
        !node.c.contains_key(mysteries_core::node::MELDER),
        "melder must be cleared"
    );
    let wiz = s.wizards.get(&w1).unwrap();
    assert_eq!(wiz.casting, None, "active casting must be cancelled");
    assert_eq!(wiz.cast_spent, 0, "cast_spent must be reset");
}

#[test]
fn razing_ai_city_worsens_diplomatic_relation_even_when_already_at_war() {
    let mut s = two_seat_game(ruleset());
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w0).set_fame(6);
        let mut writer = WizardWriter::new(tx, w1);
        writer.set_rule_profile(mysteries_core::state::RuleProfile::Ai);
        writer.set_relations(
            [(
                w0,
                mysteries_core::state::Relation {
                    pact: mysteries_core::diplomacy::TREATY_WAR,
                    dp: 0,
                    base: 0,
                    initialised: true,
                    ..Default::default()
                },
            )]
            .into_iter()
            .collect(),
        );
        writer.set_fame(7);
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Keep another city so w1 is not eliminated when the target is razed.
    let _capital = city(&mut s, w1, t(0, 0), 3, &[]);
    let _target = city(&mut s, w1, t(3, 1), 2, &[]);
    set_raze(&mut s, 0, true);
    let attacker = spawn(&mut s, 0, 1, 1);
    moves(&mut s, 0, attacker, &approach()).unwrap();

    let decision = s
        .decisions
        .iter()
        .find(|(_, d)| d.kind == conquest::CONQUEST_KIND)
        .map(|(id, _)| id.0)
        .expect("conquest decision opened");

    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision,
            option: "raze".into(),
        },
    )
    .unwrap();
    assert_eq!(captured(&out), Some((true, 0)));
    assert_eq!(fame(&s, w0), 5);
    assert_eq!(fame(&s, w1), 6);
    let rel = s.wizards.get(&w1).unwrap().relations.get(&w0).unwrap();
    assert_eq!(rel.pact, mysteries_core::diplomacy::TREATY_WAR);
    assert!(
        rel.dp < 0,
        "razing an AI rival's city must worsen dp, got {}",
        rel.dp
    );
}

#[test]
fn moving_two_stacks_onto_same_undefended_city_opens_only_one_conquest_decision() {
    let mut s = two_seat_game(ruleset());
    let w1 = wizard(&s, 1);
    let _capital = city(&mut s, w1, t(0, 0), 3, &[]);
    let _target = city(&mut s, w1, t(3, 1), 2, &[]);
    set_raze(&mut s, 0, true);

    let stack1 = spawn(&mut s, 0, 1, 1);
    let stack2 = spawn(&mut s, 0, 2, 1);
    moves(&mut s, 0, stack1, &approach()).unwrap();
    moves(&mut s, 0, stack2, &[t(2, 1), t(3, 1)]).unwrap();

    let open_conquests: Vec<_> = s
        .decisions
        .iter()
        .filter(|(_, d)| d.kind == conquest::CONQUEST_KIND)
        .map(|(id, _)| id.0)
        .collect();
    assert_eq!(
        open_conquests.len(),
        1,
        "expected exactly one conquest decision, got {open_conquests:?}"
    );

    run(
        &mut s,
        0,
        Command::Decide {
            decision: open_conquests[0],
            option: "raze".into(),
        },
    )
    .unwrap();
    assert!(
        !s.decisions
            .iter()
            .any(|(_, d)| d.kind == conquest::CONQUEST_KIND),
        "no stale conquest decision may remain after razing"
    );
}
