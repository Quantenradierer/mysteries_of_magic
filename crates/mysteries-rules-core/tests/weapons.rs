//! T-073a: the weapon grade of a unit completed in a city (UNT-03; AT-UNT-03 mechanic form;
//! design, design). The grade follows the city's guild and its catchment squares, and the
//! unit stats show the grade's bonus in their explain traces. Built on hand-made states, so each
//! number is worked out here.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset, WeaponBonus, WeaponRules};
use mysteries_core::state::{City, Components, GameState, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_map::{LayerKey, TileRef};
use mysteries_rules::{Explanation, Rules};
use mysteries_rules_core::catchment::{Landscape, SpecialYield};
use mysteries_rules_core::city::content_source;
use mysteries_rules_core::combat::{
    defence_ctx, define_combat_stats, melee_attack_ctx, ranged_attack_ctx, ranged_to_hit_ctx,
    RANGED_TO_HIT, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED,
};
use mysteries_rules_core::phase::{BuildingBonus, CityContent};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_rules_core::weapons::{city_grade, rules_from_values, ADAMANTIUM, MAGIC, MITHRIL};
use mysteries_std::fixed::Fx;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const GUILD: &str = "test:building/alchemists-guild";
const MITHRIL_CODE: u8 = 3;
const ADAMANTIUM_CODE: u8 = 4;

/// The `ruleConstants` the city content reads, with the weapon grade numbers of design.
fn values() -> BTreeMap<String, i64> {
    let mut v: BTreeMap<String, i64> = [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
        ("taxUnrest0", 0),
        ("taxUnrest1", 10),
        ("taxUnrest2", 20),
        ("taxUnrest3", 30),
        ("taxUnrest4", 45),
        ("taxUnrest5", 60),
        ("taxUnrest6", 75),
        ("rebelRounding", 0),
        ("outpostCityHouses", 10),
        ("outpostGrowthDie", 3),
        ("outpostShrinkChance", 5),
        ("outpostStreamOfLife", 10),
        ("outpostGaiasBlessing", 20),
        ("outpostChaosRift", 10),
        ("outpostFamine", 10),
        ("outpostPestilence", 10),
        ("outpostEvilPresence", 5),
        ("outpostShrinkDie", 2),
        ("unitTableLimit", 1000),
        ("unitRefuseHuman", 980),
        ("unitRefuseAi", 950),
        ("alchemyWizardTraitWeaponGrade", 1),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    for grade in 1..=3i64 {
        v.insert(format!("weaponGradeToHit{grade}"), 10);
        v.insert(format!("weaponGradeAttack{grade}"), grade - 1);
        v.insert(format!("weaponGradeDefence{grade}"), grade - 1);
    }
    v
}

/// The content: a guild that gives Magic, and a mithril and an adamantium square.
fn content() -> CityContent {
    let guild = BuildingBonus {
        id: GUILD.into(),
        content: content_source(0),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        trade_goods: false,
        special_pct: 0,
        power: 0,
        research: 0,
        weapon_grade: 1,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    let special = |grade| SpecialYield {
        gold: 0,
        max_size: 0,
        weapon_grade: grade,
        outpost_growth: 0,
        power: 0,
        unit_cost_pct: 0,
    };
    let land = Landscape {
        food_tenths: BTreeMap::new(),
        production_pct: BTreeMap::new(),
        specials: [
            (MITHRIL_CODE, special(MITHRIL)),
            (ADAMANTIUM_CODE, special(ADAMANTIUM)),
        ]
        .into_iter()
        .collect(),
        ..Default::default()
    };
    CityContent::new(&values(), vec![guild], land).expect("the test constants are complete")
}

/// One city at (10, 10) with the given buildings and special squares, owned by wizard 1.
fn game(buildings: &[&str], specials: &[(u16, u16, u8)]) -> (GameState, CityId) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    };
    for &(x, y, code) in specials {
        let i = s.map.index(TileRef { plane: 0, x, y }).unwrap();
        s.map.write(LayerKey::Special, i, u32::from(code)).unwrap();
    }
    let (id, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(4));
        c.insert(FARMERS.into(), Value::Int(2));
        let list = buildings.iter().map(|b| Value::Text((*b).into())).collect();
        c.insert(BUILDINGS.into(), Value::List(list));
        c.insert(STOCK.into(), Value::Int(0));
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<u32, Reject>(tx.create_city(City { x: 10, y: 10, c }))
    })
    .unwrap();
    (s, CityId(id))
}

/// The explain trace of `stat` in `ctx`, from a rules set with the combat stats defined.
fn explain(stat: mysteries_rules::StatId, ctx: &mysteries_rules::StatCtx) -> Explanation {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).expect("combat stats define once");
    rules.explain(stat, ctx)
}

/// Whether some step of the trace, at any depth, carries `label`.
fn has_label(e: &Explanation, label: &str) -> bool {
    e.steps.iter().any(|s| s.label.0 == label) || e.parts.iter().any(|p| has_label(p, label))
}

fn weapons() -> WeaponRules {
    let bonus = |attack, defence| WeaponBonus {
        to_hit: 10,
        attack,
        defence,
    };
    WeaponRules {
        wizard_trait_grade: 1,
        bonuses: [bonus(0, 0), bonus(1, 1), bonus(2, 2)],
    }
}

#[test]
fn a_guild_on_a_mithril_square_gives_mithril() {
    let (s, city) = game(&[GUILD], &[(11, 10, MITHRIL_CODE)]);
    assert_eq!(city_grade(&s, city, None, &content()), MITHRIL);
}

#[test]
fn adamantium_wins_over_mithril_and_a_guild_alone_gives_magic() {
    let (s, city) = game(
        &[GUILD],
        &[(11, 10, MITHRIL_CODE), (9, 10, ADAMANTIUM_CODE)],
    );
    assert_eq!(city_grade(&s, city, None, &content()), ADAMANTIUM);
    let (s, city) = game(&[GUILD], &[]);
    assert_eq!(city_grade(&s, city, None, &content()), MAGIC);
}

#[test]
fn a_mithril_square_does_nothing_without_the_guild() {
    let (s, city) = game(&[], &[(11, 10, MITHRIL_CODE)]);
    assert_eq!(city_grade(&s, city, None, &content()), 0);
}

#[test]
fn the_constants_read_by_name_and_a_missing_one_is_refused() {
    let read = rules_from_values(&values()).expect("all keys present");
    assert_eq!(read.wizard_trait_grade, 1);
    assert_eq!(read.bonuses[1].attack, 1);
    let mut partial = values();
    partial.remove("weaponGradeDefence2");
    assert!(rules_from_values(&partial).is_err());
}

/// AT-UNT-03 (mechanic form): a Swordsmen built in a guild city on a mithril square shows the
/// mithril attack and defence bonus in its stat explanation.
#[test]
fn a_swordsmen_on_mithril_shows_the_mithril_bonus_in_its_explanation() {
    let w = weapons();
    // The record: melee 2, defence 1. Mithril adds +1 attack and +1 defence (design (c)).
    let melee = explain(UNIT_MELEE, &melee_attack_ctx(2, Some(&w), MITHRIL));
    assert_eq!(melee.value, Fx::from_int(3).0, "2 record melee plus 1");
    assert!(has_label(&melee, "core:weapon-grade.mithril"));
    let defence = explain(UNIT_DEFENCE, &defence_ctx(1, Some(&w), MITHRIL));
    assert_eq!(defence.value, Fx::from_int(2).0, "1 record defence plus 1");
    assert!(has_label(&defence, "core:weapon-grade.mithril"));
}

#[test]
fn normal_units_and_units_without_melee_get_the_right_bonuses() {
    let w = weapons();
    let normal = explain(UNIT_MELEE, &melee_attack_ctx(2, Some(&w), 0));
    assert_eq!(normal.value, Fx::from_int(2).0);
    assert!(!has_label(&normal, "core:weapon-grade.mithril"));
    // A unit with no melee gets no melee bonus, but the defence bonus still applies (design (d)).
    let no_melee = explain(UNIT_MELEE, &melee_attack_ctx(0, Some(&w), MITHRIL));
    assert_eq!(no_melee.value, 0);
    let no_melee_def = explain(UNIT_DEFENCE, &defence_ctx(0, Some(&w), MITHRIL));
    assert_eq!(no_melee_def.value, Fx::from_int(1).0);
}

/// T-089b: a missile shot with a mithril grade gets +1 ranged strength (design attack bonus),
/// labelled with the grade.
#[test]
fn a_missile_shot_on_mithril_gets_the_attack_bonus() {
    let w = weapons();
    let strength = explain(UNIT_RANGED, &ranged_attack_ctx(2, Some(&w), MITHRIL, false));
    assert_eq!(
        strength.value,
        Fx::from_int(3).0,
        "2 record strength plus 1"
    );
    assert!(has_label(&strength, "core:weapon-grade.mithril"));
}

/// T-089b: adamantium gives +2 ranged strength, the attack step of the grade.
#[test]
fn a_missile_shot_on_adamantium_gets_two_more_strength() {
    let w = weapons();
    let strength = explain(
        UNIT_RANGED,
        &ranged_attack_ctx(1, Some(&w), ADAMANTIUM, false),
    );
    assert_eq!(
        strength.value,
        Fx::from_int(3).0,
        "1 record strength plus 2"
    );
    assert!(has_label(&strength, "core:weapon-grade.adamantium"));
}

/// T-089b: the grade's +1 to-hit (10 percent) reaches a missile shot as a labelled ranged to-hit
/// term.
#[test]
fn a_missile_shot_on_mithril_gets_the_to_hit_bonus() {
    let w = weapons();
    let hit = explain(
        RANGED_TO_HIT,
        &ranged_to_hit_ctx(2, Some(&w), MITHRIL, false),
    );
    assert_eq!(hit.value, Fx::from_int(10).0, "+1 to-hit is 10 percent");
    assert!(has_label(&hit, "core:weapon-grade.mithril"));
}

/// T-089b: a magic shot takes no grade bonus, neither strength nor to-hit (standard ranged types).
#[test]
fn a_magic_shot_takes_no_grade_bonus() {
    let w = weapons();
    let strength = explain(
        UNIT_RANGED,
        &ranged_attack_ctx(2, Some(&w), ADAMANTIUM, true),
    );
    assert_eq!(strength.value, Fx::from_int(2).0);
    assert!(!has_label(&strength, "core:weapon-grade.adamantium"));
    let hit = explain(
        RANGED_TO_HIT,
        &ranged_to_hit_ctx(2, Some(&w), ADAMANTIUM, true),
    );
    assert_eq!(hit.value, 0);
}

/// T-089b: a unit with no ranged strength gets no ranged grade bonus, and a Normal grade or a
/// ruleset without weapon rules gives nothing.
#[test]
fn no_strength_normal_grade_or_no_rules_gives_no_ranged_bonus() {
    let w = weapons();
    let no_strength = explain(UNIT_RANGED, &ranged_attack_ctx(0, Some(&w), MITHRIL, false));
    assert_eq!(no_strength.value, 0);
    let normal = explain(UNIT_RANGED, &ranged_attack_ctx(2, Some(&w), 0, false));
    assert_eq!(normal.value, Fx::from_int(2).0);
    let no_rules = explain(UNIT_RANGED, &ranged_attack_ctx(2, None, MITHRIL, false));
    assert_eq!(no_rules.value, Fx::from_int(2).0);
    let no_hit = explain(RANGED_TO_HIT, &ranged_to_hit_ctx(2, None, MITHRIL, false));
    assert_eq!(no_hit.value, 0);
}

/// T-089c: a thrown shot (a non-magic ranged shot, design) takes the grade's strength and
/// to-hit bonuses like a missile, and the Thrown ability is in the core registry.
#[test]
fn a_thrown_shot_takes_its_grade_bonus() {
    let w = weapons();
    let strength = explain(
        UNIT_RANGED,
        &ranged_attack_ctx(2, Some(&w), ADAMANTIUM, false),
    );
    assert_eq!(
        strength.value,
        Fx::from_int(4).0,
        "2 record strength plus adamantium's 2"
    );
    assert!(has_label(&strength, "core:weapon-grade.adamantium"));
    let hit = explain(
        RANGED_TO_HIT,
        &ranged_to_hit_ctx(2, Some(&w), ADAMANTIUM, false),
    );
    assert!(
        hit.value > 0,
        "a thrown shot takes the grade's to-hit bonus"
    );
    let registry = mysteries_rules_core::abilities::core_registry();
    let thrown = registry
        .get(mysteries_rules_core::abilities::THROWN_ID)
        .expect("Thrown is registered");
    assert_eq!(thrown.tag, mysteries_rules_core::abilities::THROWN);
}
