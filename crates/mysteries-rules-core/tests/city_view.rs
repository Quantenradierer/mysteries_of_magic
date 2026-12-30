//! T-044a: the city panel's numbers and their explain context. The city is built with
//! the core component keys; the numbers are the test content's, worked out by hand below.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_rules::Explanation;
use mysteries_rules_core::catchment::Landscape;

/// Every map square is terrain code 0 at 1.5 food: the old fixed half-food of 15.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}
use mysteries_rules_core::city::{FOOD_NET, FOOD_PRODUCED, GROWTH, MAX_SIZE};
use mysteries_rules_core::city_view::{city_ctx, city_numbers};
use mysteries_rules_core::economy::{GOLD_TOTAL, PRODUCTION};
use mysteries_rules_core::phase::{BuildingBonus, CityContent, RaceTrait};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const SPEARMAN: &str = "test:unit/spearman";

fn content() -> CityContent {
    let values: BTreeMap<String, i64> = [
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
    .collect();
    CityContent::new(&values, Vec::new(), landscape()).unwrap()
}

/// A state with one city of population 4 and 2 farmers, owned by wizard 1 (or no one), building
/// a spearman with a stock of 3.
fn game(owner: Option<i64>) -> (GameState, CityId) {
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
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(4));
        c.insert(FARMERS.into(), Value::Int(2));
        c.insert(BUILDINGS.into(), Value::List(Vec::new()));
        c.insert(STOCK.into(), Value::Int(3));
        c.insert(BUILD.into(), Value::Text(SPEARMAN.into()));
        if let Some(owner) = owner {
            c.insert(OWNER.into(), Value::Int(owner));
        }
        Ok::<u32, Reject>(tx.create_city(City { x: 3, y: 4, c }))
    })
    .unwrap();
    (s, CityId(city))
}

#[test]
fn the_panel_numbers_are_the_stats_worked_out_by_hand() {
    let (s, city) = game(Some(1));
    let n = city_numbers(&s, city, &content()).expect("the city is there");
    // Food: 2 farmers make 4, 4 citizens and no units eat 4: net 0.
    assert_eq!(n.food, 0);
    // Production: 2 workers at 2 each, and 2 farmers at 0.5 each (rounded half up): 5.
    assert_eq!(n.production, 5);
    // Gold: 4 citizens at 1 gold each at the default rate.
    assert_eq!(n.gold, 4);
    assert_eq!(n.reserve, 3);
    // Growth: max size 15 leaves room (15 - 4 + 1) / 2 = 6 points, times the scale 10 (tenths).
    assert_eq!(n.growth, 60);
    assert_eq!(n.population, 4);
    assert_eq!(n.farmers, 2);
    assert_eq!(n.build.as_deref(), Some(SPEARMAN));
    assert_eq!(n.build_cost, 4);
}

#[test]
fn an_unowned_city_pays_no_gold_and_still_reports_its_numbers() {
    let (s, city) = game(None);
    let n = city_numbers(&s, city, &content()).expect("the city is there");
    assert_eq!(n.gold, 0);
    assert_eq!(n.production, 5);
}

#[test]
fn the_explain_context_reads_the_same_numbers_as_the_panel() {
    let (s, city) = game(Some(1));
    let c = content();
    let ctx = city_ctx(&s, city, &c).expect("the context");
    let n = city_numbers(&s, city, &c).expect("the numbers");
    let explained = |stat| -> Explanation { c.rules.explain(stat, &ctx) };
    assert_eq!(explained(FOOD_NET).value, n.food * 1000);
    assert_eq!(explained(PRODUCTION).value, n.production * 1000);
    assert_eq!(explained(GOLD_TOTAL).value, n.gold * 1000);
    assert_eq!(explained(GROWTH).value, n.growth * 1000);
    assert!(
        !explained(PRODUCTION).steps.is_empty(),
        "the trace lists its sources"
    );
}

#[test]
fn a_city_that_is_not_there_has_no_numbers() {
    let (s, _) = game(Some(1));
    assert!(city_numbers(&s, CityId(99), &content()).is_none());
    assert!(city_ctx(&s, CityId(99), &content()).is_none());
}

#[test]
fn race_growth_building_food_max_size_and_housing_pct_apply_to_city_numbers() {
    let mut values: BTreeMap<String, i64> = [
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
        ("growthThreshold", 1000),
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
        ("housingSinglePopPct", 50),
        ("housingSawmillPct", 10),
        ("housingBuildersHallPct", 15),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    let _ = &mut values;

    let granary = BuildingBonus {
        id: "core:building/granary".into(),
        content: mysteries_rules_core::city::content_source(10),
        production_pct: 0,
        gold_pct: 0,
        growth: 2,
        food: 2,
        max_size: 2,
        housing: false,
        rebel_relief: 0,
        special_pct: 0,
        trade_goods: false,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    let housing = BuildingBonus {
        id: "core:building/housing".into(),
        content: mysteries_rules_core::city::content_source(11),
        production_pct: 0,
        gold_pct: 0,
        growth: 5,
        food: 0,
        max_size: 0,
        housing: true,
        rebel_relief: 0,
        special_pct: 0,
        trade_goods: false,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    let races = [(
        "core:race/trolls".to_string(),
        RaceTrait {
            growth: -2,
            ..Default::default()
        },
    )]
    .into_iter()
    .collect();
    let c = CityContent::new(&values, vec![granary, housing], landscape())
        .unwrap()
        .with_races(races);

    let (mut s, city) = game(Some(1));
    let mut r = Ruleset {
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            stock: STOCK.into(),
            ..Default::default()
        },
        ..Default::default()
    };
    r.builds.insert(
        "core:building/housing".into(),
        Build {
            cost: 0,
            special: true,
            sellable: false,
            ..Default::default()
        },
    );
    *s.ruleset_mut() = r;
    transact(&mut s, |tx| {
        let mut w = mysteries_core::state::CityWriter::new(tx, city);
        w.set_component(RACE_KEY.into(), Value::Text("core:race/trolls".into()));
        w.set_component(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("core:building/granary".into())]),
        );
        w.set_component(BUILD.into(), Value::Text("core:building/housing".into()));
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Base max size 15 + Granary 2 = 17; pop 4, 2 farmers -> 2 workers (50% housing).
    // Food: 2 farmers * 2 + Granary 2 = 6 produced, 4 eaten -> net +2.
    // Growth room: (17 - 4 + 1) / 2 = 7; + race (-2) + Granary (+2) = 7; * 10 = 70; * 150% = 105.
    let ctx = city_ctx(&s, city, &c).expect("ctx");
    assert_eq!(
        c.rules
            .stat(FOOD_PRODUCED, &ctx)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        6
    );
    assert_eq!(
        c.rules
            .stat(FOOD_NET, &ctx)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        2
    );
    assert_eq!(
        c.rules
            .stat(MAX_SIZE, &ctx)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        17
    );
    assert_eq!(
        c.rules
            .stat(GROWTH, &ctx)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        105
    );

    // Housing is an endless special build: running CITIES phase consumes production for the
    // growth bonus and must not bank hammers into STOCK.
    mysteries_rules_core::install_city_phases(&mut s, c);
    let rule = s
        .phase_rules()
        .get(mysteries_rules_core::phase::CITIES)
        .expect("cities phase");
    transact(&mut s, |tx| rule(tx).map(|_| ())).unwrap();
    let stock = s
        .cities
        .get(&city)
        .and_then(|c| c.c.get(STOCK))
        .and_then(|v| match v {
            Value::Int(n) => Some(*n),
            _ => None,
        })
        .unwrap_or(0);
    assert_eq!(
        stock, 3,
        "housing must not accumulate production stock (initial STOCK was 3)"
    );
}

#[test]
fn high_elves_growth_at_max_pop_8_and_growth_stock_exposure() {
    use mysteries_rules_core::setup::GROWTH_STOCK;

    let (mut s, city) = game(Some(1));
    let mut c = content();
    let mut races = c.races.clone();
    races.insert(
        "core:race/high-elves".into(),
        RaceTrait {
            production: None,
            double_gold: false,
            outpost_growth: 5,
            trade_gold: 0,
            growth: -2,
        },
    );
    c = c.with_races(races);
    // Set catchment food to 8 tenths per square (21 * 8 / 20 = 8 -> max_pop = 8), so (8 - 4 + 1) / 2 + (-2) = 0 growth.
    let mut land = c.land.clone();
    land.food_tenths.insert(0, 8);
    c.land = land;
    transact(&mut s, |tx| {
        let mut w = mysteries_core::state::CityWriter::new(tx, city);
        w.set_component(
            RACE_KEY.into(),
            Value::Text("core:race/high-elves".into()),
        );
        w.set_component(FARMERS.into(), Value::Int(4));
        w.set_component(GROWTH_STOCK.into(), Value::Int(136));
        Ok::<(), Reject>(())
    })
    .unwrap();

    let nums = city_numbers(&s, city, &c).expect("city_numbers");
    assert_eq!(nums.max_pop, 8);
    assert_eq!(nums.growth, 0);
    assert_eq!(nums.growth_stock, 136);
}

#[test]
fn city_ctx_explains_unit_cost_reduction_from_iron_ore() {
    use mysteries_map::{LayerKey, TileRef};
    use mysteries_rules_core::catchment::SpecialYield;
    use mysteries_rules_core::city_view::city_ctx;
    use mysteries_rules_core::economy::UNIT_COST_REDUCTION;
    use mysteries_std::fixed::Rounding;

    let (mut s, city) = game(Some(1));
    let mut c = content();
    let mut land = c.land.clone();
    land.specials.insert(
        1,
        SpecialYield {
            gold: 0,
            max_size: 0,
            weapon_grade: 0,
            outpost_growth: 0,
            power: 0,
            unit_cost_pct: -5,
        },
    );
    c.land = land;
    let index = s
        .map
        .index(TileRef {
            plane: 0,
            x: 5,
            y: 5,
        })
        .unwrap();
    s.map.write(LayerKey::Special, index, 1).unwrap();

    let ctx = city_ctx(&s, city, &c).expect("city_ctx");
    assert_eq!(
        c.rules
            .stat(UNIT_COST_REDUCTION, &ctx)
            .to_int(Rounding::Trunc),
        5
    );
}

#[test]
fn animists_guild_gives_three_food_per_farmer_and_lowers_farmers_minimum() {
    use mysteries_rules_core::city::FOOD_PRODUCED;
    use mysteries_rules_core::city_view::city_ctx;
    use mysteries_rules_core::phase::install_city_phases;
    use mysteries_rules_core::setup::BUILDINGS;
    use mysteries_std::fixed::Rounding;

    let make_content = || {
        let mut c = content();
        c.buildings.insert(
            "core:building/beastkeepers-guild".into(),
            BuildingBonus {
                id: "core:building/beastkeepers-guild".into(),
                content: mysteries_rules_core::city::content_source(12),
                production_pct: 0,
                gold_pct: 0,
                growth: 0,
                food: 0,
                max_size: 0,
                housing: false,
                rebel_relief: 1,
                special_pct: 0,
                trade_goods: false,
                power: 0,
                research: 0,
                weapon_grade: 0,
                farmer_food: 3,
                terrain_food_tenths: Default::default(),
            },
        );
        c
    };

    let (mut s, city) = game(Some(1));
    let c = make_content();
    install_city_phases(&mut s, make_content());

    // Baseline: pop 4, 2 farmers at 2 food each = 4 produced, 4 eaten -> net 0, min farmers = 2.
    assert_eq!(s.city_rules().farmers_minimum(&s, city), 2);
    let base_nums = city_numbers(&s, city, &c).expect("base city_numbers");
    assert_eq!(base_nums.food, 0);

    transact(&mut s, |tx| {
        let mut city_w = mysteries_core::state::CityWriter::new(tx, city);
        city_w.set_component(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("core:building/beastkeepers-guild".into())]),
        );
        city_w.set_component(POPULATION.into(), Value::Int(3));
        Ok::<(), Reject>(())
    })
    .unwrap();

    // With Beastkeepers' Guild: 2 farmers * 3 = 6 produced, 3 eaten -> net +3; pop 3 needs 1 farmer.
    let nums = city_numbers(&s, city, &c).expect("city_numbers with animists-guild");
    assert_eq!(nums.food, 3);
    assert_eq!(s.city_rules().farmers_minimum(&s, city), 1);

    let ctx = city_ctx(&s, city, &c).expect("city_ctx");
    assert_eq!(c.rules.stat(FOOD_PRODUCED, &ctx).to_int(Rounding::Trunc), 6);
}
