//! T-099 and T-099a: the city production weights of `mysteries_rules_core::ai_build` (standard
//! `core rules`) and the Grand Vizier phase, on test content. The profile is the test content's
//! `test:aiProfile/economy`: base weights 10/15/30/10/10/15/15/10, objective 0 (`settler-lean`,
//! builder +10) and objective 1 (`building-lean`, builder -5, four building categories +5).

use std::collections::BTreeMap;

use mysteries_core::debug::DebugOp;
use mysteries_core::options::{OptionValue, AUTO_PRODUCTION};
use mysteries_core::state::{BUILD, OWNER};
use mysteries_core::{Command, EventKind};
use mysteries_persist::setup::ai_build_profile;
use mysteries_rules_core::ai_build::{
    build_weights, choose_build, weighted_choice, BuildProfile, BuildQuery, Chooser,
};
use mysteries_scenarios::Scenario;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::common::{city_value, end_turn};

const PROFILE: &str = "test:aiProfile/economy";
const SETTLERS: &str = "test:unit/settlers";
const SWORDSMAN: &str = "test:unit/swordsman";
const PLAINS: &str = "test:race/plainsfolk";
const GRAND_VIZIER: &str = "core:grandVizier";

fn game(s: &mut Scenario) -> (u32, WizardId, BuildProfile) {
    s.with_test_content()
        .with_phase("test:phase/grandVizier", GRAND_VIZIER, "test:phase/cities")
        .new_debug_game(21, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: mysteries_rules_core::world_mapgen::RACE_KEY.into(),
            value: PLAINS.into(),
        },
    );
    let wizard = match city_value(s, city, OWNER) {
        Some(Value::Int(n)) => WizardId(u32::try_from(n).unwrap()),
        other => panic!("no owner: {other:?}"),
    };
    let profile = ai_build_profile(s.content(), PROFILE).expect("test profile");
    (city, wizard, profile)
}

fn query(profile: &BuildProfile, objective: Option<usize>, chooser: Chooser) -> BuildQuery<'_> {
    BuildQuery {
        profile,
        objective,
        turn: 10,
        chooser,
        allow_settler: true,
    }
}

fn weights(s: &Scenario, city: u32, q: &BuildQuery<'_>, need_units: bool) -> BTreeMap<String, i64> {
    let (items, weights) =
        build_weights(s.state(), CityId(city), q, need_units).expect("the city can build");
    items.into_iter().zip(weights).collect()
}

#[test]
fn a_building_weighs_its_category_base_plus_the_objectives_bump() {
    let mut s = Scenario::new("T-099");
    let (city, _, profile) = game(&mut s);
    // Market is a gold building (base 15); shrine religion (30); sawmill production (15).
    let plain = weights(&s, city, &query(&profile, None, Chooser::Computer), false);
    assert_eq!(plain["test:building/market"], 15);
    assert_eq!(plain["test:building/shrine"], 30);
    assert_eq!(plain["test:building/sawmill"], 15);
    // The building-lean objective adds 5 to gold and production, nothing to religion.
    let lean = weights(
        &s,
        city,
        &query(&profile, Some(1), Chooser::Computer),
        false,
    );
    assert_eq!(lean["test:building/market"], 20);
    assert_eq!(lean["test:building/shrine"], 30);
    assert_eq!(lean["test:building/sawmill"], 20);
}

#[test]
fn a_city_that_needs_units_weighs_its_buildings_zero_and_a_unit_by_its_squared_cost() {
    let mut s = Scenario::new("T-099");
    let (city, _, profile) = game(&mut s);
    let q = query(&profile, None, Chooser::Computer);
    let need = weights(&s, city, &q, true);
    assert_eq!(need["test:building/shrine"], 0);
    // Swordsman costs 30: (30 / 10) squared; a spearman 20: 4; the combat scale is (0 + 10) / 10.
    assert_eq!(need[SWORDSMAN], 9);
    assert_eq!(need["test:unit/spearman"], 4);
    let content = weights(&s, city, &q, false);
    assert_eq!(content["test:building/shrine"], 30);
    assert_eq!(
        content[SWORDSMAN], 0,
        "a city that needs no units builds none"
    );
}

#[test]
fn a_settler_takes_three_halves_early_and_the_objectives_builder_scale() {
    let mut s = Scenario::new("T-099");
    let (city, _, profile) = game(&mut s);
    // 9 * 3 / 2 = 13, then x (10 + 10) / 10 for settler-lean and x (-5 + 10) / 10 for building-lean.
    let settler = weights(
        &s,
        city,
        &query(&profile, Some(0), Chooser::Computer),
        false,
    );
    assert_eq!(settler[SETTLERS], 26);
    let building = weights(
        &s,
        city,
        &query(&profile, Some(1), Chooser::Computer),
        false,
    );
    assert_eq!(building[SETTLERS], 6);
    let mut late = query(&profile, Some(0), Chooser::Computer);
    late.turn = 60;
    assert_eq!(
        weights(&s, city, &late, false)[SETTLERS],
        18,
        "no early boost from turn 50"
    );
}

#[test]
fn no_second_settler_while_the_wizard_has_one_on_the_plane() {
    let mut s = Scenario::new("T-099");
    let (city, wizard, profile) = game(&mut s);
    s.add_unit(0, 3, 3);
    let unit = s.state().units.iter().map(|(id, _)| id.0).max().unwrap();
    s.debug(
        0,
        DebugOp::SetUnitType {
            unit,
            record: SETTLERS.into(),
        },
    );
    s.debug(
        0,
        DebugOp::SetUnitOwner {
            unit,
            wizard: wizard.0,
        },
    );
    let q = query(&profile, Some(0), Chooser::Computer);
    assert_eq!(weights(&s, city, &q, false)[SETTLERS], 0);
    assert_eq!(weights(&s, city, &q, true)[SETTLERS], 0);
}

#[test]
fn housing_weighs_double_in_a_small_city() {
    let mut s = Scenario::new("T-099");
    let (city, _, profile) = game(&mut s);
    let q = query(&profile, None, Chooser::Computer);
    // The capital holds 4 citizens: projects base 10, doubled.
    assert_eq!(weights(&s, city, &q, false)["test:building/housing"], 20);
    s.set_city_int(0, city, mysteries_rules_core::setup::POPULATION, 6);
    assert_eq!(weights(&s, city, &q, false)["test:building/housing"], 10);
}

#[test]
fn a_garrison_forces_the_listed_building_and_the_weights_decide_the_rest() {
    let mut s = Scenario::new("T-099");
    let (city, _, mut profile) = game(&mut s);
    // Two units stand in the capital: the first two forced buildings that are not built are picked
    // outright; the barracks is built, so the shrine (second) comes up.
    profile.forced = vec![
        "test:building/barracks".into(),
        "test:building/shrine".into(),
    ];
    let q = query(&profile, None, Chooser::Vizier);
    let pick = choose_build(s.state(), CityId(city), &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/shrine"));
    // With none forced the first die decides: need no units (1 is not above 2), first weight wins.
    profile.forced.clear();
    let q = query(&profile, None, Chooser::Vizier);
    let pick = choose_build(s.state(), CityId(city), &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/city-walls"));
}

#[test]
fn an_ai_city_rolls_for_trade_goods_the_vizier_never_does() {
    let mut s = Scenario::new("T-099");
    let (city, _, profile) = game(&mut s);
    // One city: the chance is 40 + (0 - 0) * 10 = 40 percent, so a die of 1 takes Trade Goods.
    let ai = query(&profile, None, Chooser::Computer);
    let pick = choose_build(s.state(), CityId(city), &ai, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/trade-goods"));
    let vizier = query(&profile, None, Chooser::Vizier);
    let pick = choose_build(s.state(), CityId(city), &vizier, &mut |_| 1);
    assert_ne!(pick.as_deref(), Some("test:building/trade-goods"));
}

#[test]
fn the_weighted_choice_halves_a_sum_of_512_or_more_and_rolls_one_die() {
    let mut w = vec![600, 424];
    let mut sides = 0;
    let pick = weighted_choice(&mut w, &mut |n| {
        sides = n;
        n
    });
    assert_eq!(w, vec![150, 106], "halved twice: 1024 then 512 then 256");
    assert_eq!(sides, 256);
    assert_eq!(pick, 1, "the top of the die lands on the last weight");
    let mut none = vec![0, 0];
    assert_eq!(
        weighted_choice(&mut none, &mut |_| unreachable!("no die")),
        0
    );
    let mut some = vec![0, 5, 0];
    assert_eq!(
        weighted_choice(&mut some, &mut |_| 1),
        1,
        "a zero weight is never picked"
    );
}

fn set_auto(s: &mut Scenario, wizard: WizardId, on: bool) {
    s.submit(
        0,
        Command::WizardSetAutoProduction {
            wizard: wizard.0,
            on,
        },
    );
}

#[test]
fn the_grand_vizier_picks_production_for_an_idle_city_at_the_end_of_turn() {
    let mut s = Scenario::new("T-099a");
    let (city, wizard, _) = game(&mut s);
    assert!(city_value(&s, city, BUILD).is_none(), "no build is set");
    set_auto(&mut s, wizard, true);
    assert_eq!(
        s.state()
            .wizards
            .get(&wizard)
            .unwrap()
            .options
            .get(AUTO_PRODUCTION),
        Some(&OptionValue::Bool(true))
    );
    let events = end_turn(&mut s);
    // The phase runs before the cities phase, so the pick is worked on in the same turn (the
    // test capital makes 4 points a turn; the first pick costs at most that).
    let picked: Vec<String> = events
        .iter()
        .filter_map(|e| match e {
            EventKind::BuildSet { city: c, item } if *c == city => Some(item.clone()),
            _ => None,
        })
        .collect();
    assert_eq!(picked.len(), 1, "the phase set one build: {events:?}");
    let mut completed = events.iter().any(|e| {
        matches!(e, EventKind::BuildCompleted { city: c, item } if *c == city && item == &picked[0])
    });
    for _ in 0..10 {
        if completed {
            break;
        }
        completed = end_turn(&mut s).iter().any(|e| {
            matches!(e, EventKind::BuildCompleted { city: c, item } if *c == city && item == &picked[0])
        });
    }
    assert!(
        completed,
        "and the city finished {} within 10 turns",
        picked[0]
    );
    // The completed build cleared the order; the next turn the phase picks again.
    let next = end_turn(&mut s);
    assert!(next
        .iter()
        .any(|e| matches!(e, EventKind::BuildSet { city: c, .. } if *c == city)));
    s.expect_identical_replay();
}

#[test]
fn the_grand_vizier_is_off_by_default() {
    let mut s = Scenario::new("T-099a");
    let (city, _, _) = game(&mut s);
    let events = end_turn(&mut s);
    assert_eq!(
        city_value(&s, city, BUILD),
        None,
        "off: nothing is picked, the city stays idle ()"
    );
    assert!(!events
        .iter()
        .any(|e| matches!(e, EventKind::BuildSet { .. })));
}

#[test]
fn the_grand_vizier_leaves_a_build_the_player_set_alone() {
    let mut s = Scenario::new("T-099a");
    let (city, wizard, _) = game(&mut s);
    // City walls cost 12: one turn at 4 points does not finish them.
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: "test:building/city-walls".into(),
        },
    );
    set_auto(&mut s, wizard, true);
    end_turn(&mut s);
    assert_eq!(
        city_value(&s, city, BUILD),
        Some(Value::Text("test:building/city-walls".into())),
        "a build the player set stays"
    );
    set_auto(&mut s, wizard, false);
    assert_eq!(
        s.state()
            .wizards
            .get(&wizard)
            .unwrap()
            .options
            .get(AUTO_PRODUCTION),
        Some(&OptionValue::Bool(false))
    );
}

#[test]
fn the_grand_vizier_keeps_picking_as_builds_complete() {
    let mut s = Scenario::new("T-099a");
    let (city, wizard, _) = game(&mut s);
    set_auto(&mut s, wizard, true);
    let mut completed = 0;
    for _ in 0..20 {
        completed += end_turn(&mut s)
            .iter()
            .filter(|e| matches!(e, EventKind::BuildCompleted { .. }))
            .count();
    }
    assert!(completed >= 1, "the city finished something on its own");
    assert!(city_value(&s, city, BUILD).is_some(), "and picked the next");
}

#[test]
fn ai_prioritizes_city_walls_when_configured_and_mature() {
    let mut s = Scenario::new("Round-68D-walls");
    let (city, _, mut profile) = game(&mut s);
    profile.city_walls = Some("test:building/city-walls".into());
    // Turn 30+, 2+ garrison units (already 2 in capital), pop >= 4 (already 4 in capital).
    let q = BuildQuery {
        profile: &profile,
        objective: None,
        turn: 35,
        chooser: Chooser::Computer,
        allow_settler: true,
    };
    let (items, weights) = build_weights(s.state(), CityId(city), &q, false).unwrap();
    let wall_idx = items
        .iter()
        .position(|i| i == "test:building/city-walls")
        .expect("city-walls in build list");
    assert!(
        weights[wall_idx] >= 60,
        "city_walls weight should be boosted (>= 60), got {}",
        weights[wall_idx]
    );
    // With draw returning 1 (<= 30), choose_build picks city-walls directly.
    let pick = choose_build(s.state(), CityId(city), &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/city-walls"));
}
