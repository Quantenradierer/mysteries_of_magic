//! T-818a: hero abilities (HER-04, ECO-01, ECO-07, ECO-11, CMB-07). Each test asserts the
//! outcome of the rule: melee damage that scales with hero level, the Super 1.5x form, random
//! picks held in the abilities component, and the research, gold and fame a hero adds.

use crate::common::{act, profile, run, spawn, step_in, t};

use mysteries_combat::Act;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::abilities::{
    hero_fame, hero_noble_gold, hero_research, AGILITY_ID, LEGENDARY_ID, MIGHT_ID, MIGHT_SUPER_ID,
    NOBLE_ID, SAGE_ID, SAGE_SUPER_ID,
};
use mysteries_rules_core::combat::{EXPERIENCE, HERO};
use mysteries_rules_core::experience::ABILITIES;
use mysteries_std::ids::{BattleId, SeatId, UnitId};
use mysteries_std::value::Value;

const PLAIN: u8 = 0;

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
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
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}

fn duel(
    s: &mut GameState,
    attacker: (i64, i64, i64, i64),
    defender: (i64, i64, i64, i64),
) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    profile(s, a, attacker.0, attacker.1, attacker.2, attacker.3);
    profile(s, d, defender.0, defender.1, defender.2, defender.3);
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

fn close_in(s: &mut GameState, battle: BattleId, d: u32, a: u32) {
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let path = step_in(s, battle, a, d);
    act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
}

fn pool(s: &GameState, battle: BattleId, unit: u32) -> u32 {
    let b = s.battles.get(&battle).expect("battle exists");
    let c = b.combatants.get(&UnitId(unit)).expect("unit in battle");
    u32::from(c.figures) * u32::from(c.hits) - u32::from(c.wounds)
}

fn levels(s: &mut GameState) {
    let values = [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpHero1", 20),
        ("xpHero2", 60),
        ("xpHero3", 120),
        ("xpHero4", 200),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    let l = mysteries_rules_core::combat::combat_levels_from_values(&values).unwrap();
    mysteries_rules_core::combat::install_combat_levels(s, l);
}

fn make_hero(s: &mut GameState, unit: u32, abilities: &[&str], xp: i64) {
    let u = s.units.get_mut(&UnitId(unit)).unwrap();
    u.c.insert(HERO.to_string(), Value::Bool(true));
    u.c.insert(EXPERIENCE.to_string(), Value::Int(xp));
    u.c.insert(
        ABILITIES.to_string(),
        Value::List(abilities.iter().map(|a| Value::Text((*a).into())).collect()),
    );
}

/// Damage the hero attacker (3 figures, melee 5) deals to a defence-4 stack of pool 30.
fn hero_melee_damage(abilities: &[&str], xp: i64) -> u32 {
    let mut s = game();
    levels(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    let (a, d, battle) = duel(&mut s, (3, 2, 5, 0), (6, 5, 0, 4));
    make_hero(&mut s, a, abilities, xp);
    close_in(&mut s, battle, d, a);
    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    before - pool(&s, battle, d)
}

#[test]
fn might_adds_one_melee_per_hero_level() {
    assert_eq!(hero_melee_damage(&[], 0), 3, "no ability: 1 per figure");
    // Level 1 (xp < xpHero1 ... level number 1): +1 melee, 2 per figure.
    assert_eq!(hero_melee_damage(&[MIGHT_ID], 0), 6);
    // XP 120 is level 4 here: +4 melee, 5 per figure.
    assert_eq!(hero_melee_damage(&[MIGHT_ID], 120), 15);
}

#[test]
fn super_might_is_one_and_a_half_times_per_level() {
    // Level 3 (xp 60): Might +3 is 6 damage per... 3 figures x 4 = 12; Super +4 (3 x 3/2) = 15.
    let normal = hero_melee_damage(&[MIGHT_ID], 60);
    let sup = hero_melee_damage(&[MIGHT_SUPER_ID], 60);
    assert_eq!(normal, 12);
    assert_eq!(sup, 15);
}

#[test]
fn a_random_pick_in_the_abilities_component_acts_in_battle() {
    // The Shade case (AT-HER-05): the pick lives in the unit's component, not its record.
    let with = hero_melee_damage(&[MIGHT_ID], 0);
    let without = hero_melee_damage(&[], 0);
    assert!(with > without);
}

fn hero_unit(s: &mut GameState, seat: u32, abilities: &[&str], xp: i64) -> u32 {
    let u = spawn(s, seat, 1, 1);
    make_hero(s, u, abilities, xp);
    u
}

#[test]
fn sage_adds_three_research_per_level_and_super_one_and_a_half() {
    let mut s = game();
    levels(&mut s);
    let w = crate::common::wizard_of(&s, 0);
    hero_unit(&mut s, 0, &[SAGE_ID], 60); // level 3
    assert_eq!(hero_research(&s, w), 9);
    hero_unit(&mut s, 0, &[SAGE_SUPER_ID], 60); // 3 x 3 x 3/2 = 13
    assert_eq!(hero_research(&s, w), 9 + 13);
    assert_eq!(hero_research(&s, crate::common::wizard_of(&s, 1)), 0);
}

#[test]
fn noble_pays_gold_and_legendary_adds_fame_per_level() {
    let mut s = game();
    levels(&mut s);
    let w = crate::common::wizard_of(&s, 0);
    assert_eq!((hero_noble_gold(&s, w), hero_fame(&s, w)), (0, 0));
    hero_unit(&mut s, 0, &[NOBLE_ID, LEGENDARY_ID], 20); // level 2
    assert_eq!(hero_noble_gold(&s, w), 10);
    assert_eq!(hero_fame(&s, w), 6);
    assert_eq!(mysteries_rules_core::offers::enchant_fame(&s, w), 6);
}

#[test]
fn caster_pool_is_two_and_a_half_times_skill_plus_one_per_level() {
    let mut s = game();
    levels(&mut s);
    let u = hero_unit(
        &mut s,
        0,
        &[mysteries_rules_core::abilities::CASTER_ID],
        20,
    ); // level 2
       // skill 1 pick: 2.5 x (1+1) x 2 = 10
    assert_eq!(
        mysteries_rules_core::combat::caster_pool(&s, UnitId(u)),
        10
    );
}

fn damage_to_hero(abilities: &[&str], xp: i64) -> u32 {
    let mut s = game();
    levels(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    let (a, d, battle) = duel(&mut s, (3, 2, 5, 0), (6, 5, 0, 2));
    make_hero(&mut s, d, abilities, xp);
    close_in(&mut s, battle, d, a);
    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    before - pool(&s, battle, d)
}

#[test]
fn agility_adds_one_defence_per_hero_level() {
    assert_eq!(damage_to_hero(&[], 0), 9);
    assert_eq!(damage_to_hero(&[AGILITY_ID], 0), 6);
    assert_eq!(
        damage_to_hero(&[AGILITY_ID], 60),
        0,
        "level 3: defence 5 blocks melee 5"
    );
}
