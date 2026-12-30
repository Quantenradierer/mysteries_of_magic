//! Heroes (T-076; HER-02 to HER-05; AT-HER-05, AT-HER-06).
//!
//! Hiring gives a hero its fixed abilities plus its random picks; experience raises hero levels
//! from the `xpHero` thresholds, and each level reached raises a `HeroLevelUp` event.

use std::collections::BTreeMap;

use mysteries_core::state::UnitWriter;
use mysteries_core::tx::transact;
use mysteries_core::{EventKind, GameState, Reject, Visibility};
use mysteries_map::TileRef;
use mysteries_rules_core::combat::{EXPERIENCE, HERO};
use mysteries_rules_core::experience::{self, XpConstants, XpContent, ABILITIES};
use mysteries_rules_core::heroes::{hire_hero, HeroDef};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const LEADERSHIP: &str = "test:ability/leadership";
const LEGENDARY: &str = "test:ability/legendary";

/// Shade-like test hero: two fixed abilities and one pick from a three-entry table.
fn test_hero() -> HeroDef {
    HeroDef {
        id: "test:unit/hero-shade".to_string(),
        fame: 0,
        fixed: vec![LEADERSHIP.to_string(), LEGENDARY.to_string()],
        random_table: vec![
            "test:ability/agility".to_string(),
            "test:ability/might".to_string(),
            "test:ability/charmed".to_string(),
        ],
        random_picks: 1,
    }
}

fn at() -> TileRef {
    TileRef {
        plane: 0,
        x: 1,
        y: 1,
    }
}

fn abilities_of(s: &GameState, id: UnitId) -> Vec<String> {
    match s.units.get(&id).and_then(|u| u.c.get(ABILITIES)) {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

fn values() -> BTreeMap<String, i64> {
    [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpNormalCap", 120),
        ("xpHero1", 20),
        ("xpHero2", 60),
        ("xpHero3", 120),
        ("xpHero4", 200),
        ("xpHero5", 300),
        ("xpHero6", 450),
        ("xpHero7", 600),
        ("xpHero8", 1000),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn content() -> XpContent {
    XpContent::new(&values()).expect("the xp content builds")
}

fn state() -> GameState {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_xp_phase(&mut s, content());
    s
}

#[test]
fn at_her_05_hiring_gives_fixed_abilities_plus_one_random() {
    let mut s = state();
    let def = test_hero();
    let (id, _) = transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 6))
        .expect("the hire is accepted");
    let held = abilities_of(&s, id);
    assert!(held.contains(&LEADERSHIP.to_string()));
    assert!(held.contains(&LEGENDARY.to_string()));
    let picked: Vec<&String> = held
        .iter()
        .filter(|a| def.random_table.contains(a))
        .collect();
    assert_eq!(picked.len(), 1, "exactly one random ability: {held:?}");
    let unit = s.units.get(&id).expect("the hero exists");
    assert_eq!(unit.owner, Some(WIZARD));
    assert!(unit.c.contains_key(HERO), "the hero marker is set");
    assert_eq!(unit.c.get(EXPERIENCE), Some(&Value::Int(0)));
}

#[test]
fn the_random_pick_is_deterministic_for_a_seed() {
    let def = test_hero();
    let pick = |mut s: GameState| {
        let (id, _) = transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 6)).unwrap();
        abilities_of(&s, id)
    };
    assert_eq!(pick(state()), pick(state()));
}

#[test]
fn a_hero_limit_refuses_the_hire_and_changes_nothing() {
    let mut s = state();
    let def = test_hero();
    transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 1)).expect("the first hire");
    let units_before = s.units.len();
    let result = transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 1));
    assert!(matches!(result, Err(Reject::HeroLimit(1))));
    assert_eq!(
        s.units.len(),
        units_before,
        "a refused hire creates no unit"
    );
}

#[test]
fn fame_below_the_requirement_refuses_the_hire() {
    let mut s = state();
    let mut def = test_hero();
    def.fame = 40;
    assert!(transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 39, 6)).is_err());
    assert!(transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 40, 6)).is_ok());
}

#[test]
fn at_her_06_a_hero_at_199_xp_reaches_champion_and_raises_a_level_up() {
    let mut s = state();
    let def = test_hero();
    let (id, _) = transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 6)).unwrap();
    transact(&mut s, |tx| {
        UnitWriter::new(tx, id).set_component(EXPERIENCE.to_string(), Value::Int(199));
        Ok::<_, Reject>(())
    })
    .expect("the test sets the XP");
    let (events, _) =
        transact(&mut s, |tx| experience::xp_phase(tx, &content())).expect("the xp phase runs");
    let value = match s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)) {
        Some(Value::Int(n)) => *n,
        _ => panic!("the hero keeps its XP"),
    };
    assert_eq!(value, 200);
    let levels: Vec<(i64, Visibility)> = events
        .iter()
        .filter_map(|(kind, vis)| match kind {
            EventKind::HeroLevelUp { unit, level } if *unit == id.0 => Some((*level, vis.clone())),
            _ => None,
        })
        .collect();
    assert_eq!(
        levels,
        vec![(4, Visibility::Owner(WIZARD))],
        "Champion is hero level 4"
    );
}

#[test]
fn hero_levels_come_from_the_data_thresholds() {
    let c = XpConstants::from_values(&values()).unwrap();
    assert_eq!(c.hero_level_from_xp(0), 0);
    assert_eq!(c.hero_level_from_xp(199), 3);
    assert_eq!(c.hero_level_from_xp(200), 4);
    assert_eq!(c.hero_level_from_xp(1000), 8);
}

#[test]
fn t956_fixed_abilities_in_record_are_not_duplicated_and_old_saves_dedup() {
    let caster = "core:ability/caster-spell-caster";
    let healer = "core:ability/healer";
    let commander = "core:ability/commander";
    let lucky = "core:ability/lucky";

    let aurea = HeroDef {
        id: "core:unit/aurea".to_string(),
        fame: 0,
        fixed: vec![caster.to_string(), healer.to_string(), commander.to_string()],
        random_table: vec![lucky.to_string()],
        random_picks: 1,
    };

    let mut s = state();
    s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.to_string();
    s.ruleset_mut().unit_abilities.insert(
        aurea.id.clone(),
        vec![caster.to_string(), healer.to_string(), commander.to_string()],
    );

    let (id, _) =
        transact(&mut s, |tx| hire_hero(tx, &aurea, WIZARD, at(), 0, 6)).expect("hire succeeds");

    // Stored component holds only the random pick, not copies of the record's fixed abilities.
    assert_eq!(abilities_of(&s, id), vec![lucky.to_string()]);
    let unit = s.units.get(&id).unwrap();
    assert_eq!(
        experience::held_abilities(&s, unit),
        vec![
            caster.to_string(),
            healer.to_string(),
            commander.to_string(),
            lucky.to_string(),
        ]
    );
    assert_eq!(experience::unit_level(&content(), &s, id), Some(1));

    // Old save shape: ABILITIES component repeats the fixed abilities as well as the pick.
    transact(&mut s, |tx| {
        UnitWriter::new(tx, id).set_component(
            ABILITIES.to_string(),
            Value::List(vec![
                Value::Text(caster.to_string()),
                Value::Text(healer.to_string()),
                Value::Text(commander.to_string()),
                Value::Text(lucky.to_string()),
            ]),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    let unit = s.units.get(&id).unwrap();
    assert_eq!(
        experience::held_abilities(&s, unit),
        vec![
            caster.to_string(),
            healer.to_string(),
            commander.to_string(),
            lucky.to_string(),
        ]
    );
    assert_eq!(
        mysteries_rules_core::combat_spells::abilities_of(&s, id),
        vec![
            caster.to_string(),
            healer.to_string(),
            commander.to_string(),
            lucky.to_string(),
        ]
    );
    assert_eq!(experience::unit_level(&content(), &s, id), Some(1));
}
