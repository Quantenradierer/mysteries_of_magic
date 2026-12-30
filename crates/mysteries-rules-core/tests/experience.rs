//! Experience levels and per-turn experience (T-074; UNT-04, AT-UNT-04; design to design).
//!
//! Normal units gain 1 XP per turn (not undead, fantastic or summoned units), stop at the normal
//! cap of 120, and their level comes from the XP thresholds plus one level per Tactician and per
//! Crusade grant. The XP phase is `core:xp`.

use std::collections::BTreeMap;

use mysteries_core::state::Unit;
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_rules_core::abilities::{CRUSADE_ID, COMMANDER_ID};
use mysteries_rules_core::combat::EXPERIENCE;
use mysteries_rules_core::experience::{self, unit_level, XpConstants, XpContent, XP_PHASE};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const RECRUIT: i64 = 0;
const ELITE: i64 = 3;

fn values() -> BTreeMap<String, i64> {
    [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpNormalCap", 120),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn content() -> XpContent {
    XpContent::new(&values()).expect("the xp content builds")
}

fn state_with(unit: Unit) -> (GameState, UnitId) {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_xp_phase(&mut s, content());
    let (id, _) = transact(&mut s, |tx| Ok::<_, Reject>(tx.create_unit(unit.clone())))
        .expect("the unit is created");
    (s, id)
}

fn owned(xp: i64) -> Unit {
    let mut unit = Unit {
        x: 1,
        y: 1,
        c: BTreeMap::new(),
        owner: Some(WIZARD),
        moves_left: 2,
    };
    unit.c.insert(EXPERIENCE.to_string(), Value::Int(xp));
    unit
}

fn xp_of(s: &GameState, id: UnitId) -> i64 {
    match s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

fn run_turn(s: &mut GameState) {
    assert!(
        s.phase_rules().get(XP_PHASE).is_some(),
        "the xp phase is installed"
    );
    transact(s, |tx| experience::xp_phase(tx, &content())).expect("the xp phase runs");
}

#[test]
fn thresholds_come_from_data() {
    let c = XpConstants::from_values(&values()).unwrap();
    assert_eq!(c.regular, 20);
    assert_eq!(c.veteran, 60);
    assert_eq!(c.elite, 120);
    assert_eq!(c.normal_cap, 120);
    let missing = BTreeMap::new();
    assert!(XpConstants::from_values(&missing).is_err());
}

#[test]
fn level_follows_the_thresholds() {
    let (s, id) = state_with(owned(119));
    assert_eq!(unit_level(&content(), &s, id), Some(2), "119 XP is Veteran");
    let (s, id) = state_with(owned(120));
    assert_eq!(unit_level(&content(), &s, id), Some(ELITE as u8));
    let (s, id) = state_with(owned(0));
    assert_eq!(unit_level(&content(), &s, id), Some(RECRUIT as u8));
}

#[test]
fn a_normal_unit_gains_one_xp_per_turn() {
    let (mut s, id) = state_with(owned(0));
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 1);
}

#[test]
fn a_unit_without_experience_gains_none() {
    let mut unit = owned(0);
    unit.c
        .insert(experience::NO_XP.to_string(), Value::Bool(true));
    let (mut s, id) = state_with(unit);
    run_turn(&mut s);
    assert_eq!(
        xp_of(&s, id),
        0,
        "undead and fantastic units carry the no-XP tag"
    );
}

#[test]
fn a_summoned_unit_gains_none() {
    let mut unit = owned(0);
    unit.c.insert(
        mysteries_rules_core::combat::SUMMONED.to_string(),
        Value::Bool(true),
    );
    let (mut s, id) = state_with(unit);
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 0);
}

#[test]
fn an_ownerless_unit_gains_none() {
    let mut unit = owned(0);
    unit.owner = None;
    let (mut s, id) = state_with(unit);
    run_turn(&mut s);
    assert_eq!(
        xp_of(&s, id),
        0,
        "guardians have no owner and gain no experience"
    );
}

#[test]
fn at_unt_04_119_xp_becomes_elite_and_stops_at_120() {
    let (mut s, id) = state_with(owned(119));
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 120, "the top normal level at 120");
    assert_eq!(unit_level(&content(), &s, id), Some(ELITE as u8));
    run_turn(&mut s);
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 120, "XP stops at the cap");
}

#[test]
fn xp_above_the_cap_is_not_cut_by_the_turn_end() {
    // Battle experience is capped when it is awarded; the phase does not cut it.
    let (mut s, id) = state_with(owned(125));
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 125);
}

#[test]
fn at_unt_04_commander_and_crusade_give_champion_past_the_cap() {
    let mut unit = owned(119);
    unit.c.insert(
        experience::ABILITIES.to_string(),
        Value::List(vec![
            Value::Text(COMMANDER_ID.to_string()),
            Value::Text(CRUSADE_ID.to_string()),
        ]),
    );
    let (mut s, id) = state_with(unit);
    run_turn(&mut s);
    assert_eq!(xp_of(&s, id), 120);
    assert_eq!(
        unit_level(&content(), &s, id),
        Some(5),
        "Elite plus Tactician and Crusade is Champion"
    );
}

#[test]
fn commander_alone_gives_ultra_elite() {
    let mut unit = owned(120);
    unit.c.insert(
        experience::ABILITIES.to_string(),
        Value::List(vec![Value::Text(COMMANDER_ID.to_string())]),
    );
    let (s, id) = state_with(unit);
    assert_eq!(unit_level(&content(), &s, id), Some(4));
}

#[test]
fn level_component_is_floor_that_xp_can_surpass() {
    let mut unit = owned(0);
    unit.c.insert(experience::LEVEL.to_string(), Value::Int(1));
    let (s, id) = state_with(unit);
    assert_eq!(unit_level(&content(), &s, id), Some(1));

    let mut veteran = owned(60);
    veteran
        .c
        .insert(experience::LEVEL.to_string(), Value::Int(1));
    let (s, id) = state_with(veteran);
    assert_eq!(unit_level(&content(), &s, id), Some(2));
}
