//! an owned city with no build stays idle (`None`) instead of defaulting to Trade
//! Goods, and accrues production into stock. Neutral cities and content without Trade Goods stay `None`.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, RuleProfile, Wizard, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::city::content_source;
use mysteries_rules_core::phase::{BuildingBonus, CityContent, CITIES, GOLD};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const SPEARMAN: &str = "test:unit/spearman";
const TRADE_BUILD: &str = "test:build/trade-goods";

fn values() -> BTreeMap<String, i64> {
    [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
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
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}

/// The content with the Trade Goods build, and the content without it. Both name Housing, which
/// only applies once `with_housing` adds its build.
fn content(with_trade: bool) -> CityContent {
    let values = values();
    let mut bonuses = if with_trade {
        vec![BuildingBonus {
            id: TRADE_BUILD.into(),
            content: content_source(2),
            production_pct: 0,
            gold_pct: 0,
            growth: 0,
            food: 0,
            max_size: 0,
            housing: false,
            rebel_relief: 0,
            trade_goods: true,
            special_pct: 0,
            power: 0,
            research: 0,
            weapon_grade: 0,
            farmer_food: 0,
            terrain_food_tenths: Default::default(),
        }]
    } else {
        Vec::new()
    };
    let housing = BuildingBonus {
        id: HOUSING.into(),
        content: content_source(3),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: true,
        rebel_relief: 0,
        trade_goods: false,
        special_pct: 0,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    bonuses.push(housing);
    CityContent::new(&values, bonuses, landscape()).unwrap()
}

fn wizard() -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(0),
        rule_profile: RuleProfile::Human,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

/// A state with wizard 1 and one city. `owner` picks the owner (None: neutral), `build` the
/// optional build, `stock` its production stock.
fn game(
    with_trade: bool,
    owner: Option<i64>,
    build: Option<&str>,
    stock: i64,
) -> (GameState, CityId, WizardId) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        builds: BTreeMap::from([(
            SPEARMAN.to_string(),
            Build {
                cost: 4,
                unit: true,
                requires: Vec::new(),
                ..Default::default()
            },
        )]),
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    };
    let ((owner_id, city), _) = transact(&mut s, |tx| {
        let owner_id = tx.create_wizard(wizard());
        let mut c = Components::new();
        // Population 10 with no farmers: 8 workers (after the unrest tax) make 16 a turn.
        c.insert(POPULATION.into(), Value::Int(10));
        c.insert(FARMERS.into(), Value::Int(0));
        c.insert(BUILDINGS.into(), Value::List(Vec::new()));
        c.insert(STOCK.into(), Value::Int(stock));
        if let Some(owner) = owner {
            c.insert(OWNER.into(), Value::Int(owner));
        }
        if let Some(build) = build {
            c.insert(BUILD.into(), Value::Text(build.into()));
        }
        Ok::<_, Reject>((owner_id, tx.create_city(City { x: 10, y: 10, c })))
    })
    .unwrap();
    mysteries_rules_core::install_city_phases(&mut s, content(with_trade));
    (s, CityId(city), owner_id)
}

fn phase(s: &mut GameState, name: &str) {
    let rule = s.phase_rules().get(name).expect("the phase is installed");
    transact(s, |tx| rule(tx)).unwrap();
}

fn component(s: &GameState, id: CityId, key: &str) -> Option<Value> {
    s.cities.get(&id).and_then(|c| c.c.get(key).cloned())
}

#[test]
fn owned_city_with_no_build_stays_null_and_accrues_stock() {
    // an owned city with no build stays idle (`None`), so its 16 production accrues
    // into stock instead of turning into Trade Goods gold.
    let (mut s, id, owner) = game(true, Some(1), None, 0);
    phase(&mut s, CITIES);
    assert_eq!(
        component(&s, id, BUILD),
        None,
        "an empty build stays idle (None)"
    );
    assert_eq!(
        component(&s, id, STOCK),
        Some(Value::Int(16)),
        "production accrues into stock while idle"
    );
    phase(&mut s, GOLD);
    let gold = s.wizards.get(&owner).map(|w| w.gold).unwrap_or_default();
    assert_eq!(gold, 8, "only the 8 tax gold is paid");
}

#[test]
fn neutral_city_without_build_stays_null() {
    // A neutral city keeps accruing stock: no default is written for it.
    let (mut s, id, _) = game(true, None, None, 0);
    phase(&mut s, CITIES);
    assert_eq!(component(&s, id, BUILD), None, "neutral cities stay null");
    assert_eq!(
        component(&s, id, STOCK),
        Some(Value::Int(16)),
        "the production accrues as before"
    );
}

#[test]
fn no_trade_goods_content_keeps_null() {
    // Content without a Trade Goods build writes no default: the city stays idle as before.
    let (mut s, id, _) = game(false, Some(1), None, 0);
    phase(&mut s, CITIES);
    assert_eq!(component(&s, id, BUILD), None, "no default without content");
    assert_eq!(
        component(&s, id, STOCK),
        Some(Value::Int(16)),
        "the production accrues as before"
    );
}

#[test]
fn explicit_build_is_kept_over_the_default() {
    // A city that already builds something keeps it: the default only fills the empty slot.
    let (mut s, _id, _) = game(true, Some(1), Some(SPEARMAN), 0);
    phase(&mut s, CITIES);
    assert_eq!(s.units.len(), 1, "the spearman completes on its own");
    // With stock below the cost the build stays.
    let (mut s, id, _) = game(true, Some(1), Some(SPEARMAN), 0);
    s.ruleset_mut().builds.get_mut(SPEARMAN).unwrap().cost = 1000;
    phase(&mut s, CITIES);
    assert_eq!(
        component(&s, id, BUILD),
        Some(Value::Text(SPEARMAN.into())),
        "the explicit build is never overwritten"
    );
}

#[test]
fn city_start_level_buildings_and_enchantment_grant_starting_level() {
    use mysteries_core::state::{CityWriter, Enchantment, TargetRef, Unit};

    let (mut s, id, owner) = game(true, Some(1), Some(SPEARMAN), 0);
    *s.phase_rules_mut() = Default::default();
    let mut start_levels = BTreeMap::new();
    start_levels.insert("core:building/fighters-guild".to_string(), 1);
    start_levels.insert("core:building/war-college".to_string(), 2);
    start_levels.insert("core:spell/altar-of-battle".to_string(), 3);
    mysteries_rules_core::install_city_phases(
        &mut s,
        content(true).with_start_levels(start_levels),
    );

    // Fighters' Guild -> level 1 (Regular)
    transact(&mut s, |tx| {
        CityWriter::new(tx, id).set_component(
            BUILDINGS.to_string(),
            Value::List(vec![Value::Text(
                "core:building/fighters-guild".to_string(),
            )]),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    phase(&mut s, CITIES);
    let (uid, level1) = {
        let (uid, unit) = s.units.iter().next().expect("unit 1 spawned");
        (
            *uid,
            unit.c
                .get(mysteries_rules_core::experience::LEVEL)
                .cloned(),
        )
    };
    assert_eq!(
        level1,
        Some(Value::Int(1)),
        "Fighters' Guild grants level 1 (Regular)"
    );

    // War College -> level 2 (Veteran)
    transact(&mut s, |tx| {
        tx.remove::<Unit>(&uid);
        let mut cw = CityWriter::new(tx, id);
        cw.set_component(
            BUILDINGS.to_string(),
            Value::List(vec![
                Value::Text("core:building/fighters-guild".to_string()),
                Value::Text("core:building/war-college".to_string()),
            ]),
        );
        cw.set_component(BUILD.to_string(), Value::Text(SPEARMAN.into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    phase(&mut s, CITIES);
    let (uid2, level2) = {
        let (uid2, unit2) = s.units.iter().next().expect("unit 2 spawned");
        (
            *uid2,
            unit2
                .c
                .get(mysteries_rules_core::experience::LEVEL)
                .cloned(),
        )
    };
    assert_eq!(
        level2,
        Some(Value::Int(2)),
        "War College grants level 2 (Veteran)"
    );

    // Altar of Battle -> level 3 (Elite)
    transact(&mut s, |tx| {
        tx.remove::<Unit>(&uid2);
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(id),
            caster: owner,
            record: "core:spell/altar-of-battle".to_string(),
            upkeep: 0,
            cost: 0,
        });
        CityWriter::new(tx, id).set_component(BUILD.to_string(), Value::Text(SPEARMAN.into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    phase(&mut s, CITIES);
    let (_, unit3) = s.units.iter().next().expect("unit 3 spawned");
    assert_eq!(
        unit3.c.get(mysteries_rules_core::experience::LEVEL),
        Some(&Value::Int(3)),
        "Altar of Battle grants level 3 (Elite)"
    );
}

#[test]
fn a_completed_build_starts_the_next_item_of_the_queue() {
    const HALL: &str = "test:building/hall";
    const GONE: &str = "test:building/needs-what-is-gone";
    let (mut s, id, _) = game(true, Some(1), Some(SPEARMAN), 3);
    for (item, requires) in [
        (HALL, vec![]),
        (GONE, vec!["test:building/none".to_string()]),
    ] {
        s.ruleset_mut().builds.insert(
            item.into(),
            Build {
                cost: 500,
                requires,
                ..Default::default()
            },
        );
    }
    // The second item lost its requirement after it was queued: the city skips it.
    let items = [GONE, HALL, SPEARMAN].map(|i| Value::Text(i.into()));
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, id).set_component(
            mysteries_core::state::QUEUE.into(),
            Value::List(items.to_vec()),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    phase(&mut s, CITIES);
    assert_eq!(s.units.len(), 1, "the spearman is built");
    assert_eq!(component(&s, id, BUILD), Some(Value::Text(HALL.into())));
    assert_eq!(mysteries_core::cities::queue_of(&s, id.0), [SPEARMAN]);
}

const GRANARY: &str = "test:build/granary";
const HOUSING: &str = "test:build/housing";

/// Adds the Granary and the Housing builds to a `game`.
fn with_housing(s: &mut GameState) {
    for (id, cost, special) in [(GRANARY, 4, false), (HOUSING, 0, true)] {
        s.ruleset_mut().builds.insert(
            id.to_string(),
            Build {
                cost,
                special,
                ..Default::default()
            },
        );
    }
}

#[test]
fn a_human_city_keeps_producing_the_same_unit_when_the_queue_is_empty() {
    let (mut s, id, _) = game(false, Some(1), Some(SPEARMAN), 0);
    with_housing(&mut s);
    phase(&mut s, CITIES);
    assert_eq!(s.units.len(), 1);
    assert_eq!(component(&s, id, BUILD), Some(Value::Text(SPEARMAN.into())));
    phase(&mut s, CITIES);
    assert_eq!(s.units.len(), 2);
}

#[test]
fn a_human_city_switches_to_housing_after_a_building_when_the_queue_is_empty() {
    let (mut s, id, _) = game(false, Some(1), Some(GRANARY), 0);
    with_housing(&mut s);
    phase(&mut s, CITIES);
    assert_eq!(component(&s, id, BUILD), Some(Value::Text(HOUSING.into())));
}

#[test]
fn an_ai_city_is_left_to_choose_its_next_build() {
    for build in [SPEARMAN, GRANARY] {
        let (mut s, id, owner) = game(false, Some(1), Some(build), 0);
        with_housing(&mut s);
        s.wizards.get_mut(&owner).unwrap().rule_profile = RuleProfile::Ai;
        phase(&mut s, CITIES);
        assert_eq!(component(&s, id, BUILD), None);
    }
}

#[test]
fn a_city_under_the_grand_vizier_is_left_idle_for_it_to_fill() {
    for build in [SPEARMAN, GRANARY] {
        let (mut s, id, owner) = game(false, Some(1), Some(build), 0);
        with_housing(&mut s);
        s.wizards.get_mut(&owner).unwrap().options.insert(
            mysteries_core::options::AUTO_PRODUCTION.into(),
            mysteries_core::options::OptionValue::Bool(true),
        );
        phase(&mut s, CITIES);
        assert_eq!(component(&s, id, BUILD), None);
    }
}
