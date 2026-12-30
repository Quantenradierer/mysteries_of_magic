//! T-067: the catchment read from the map (CTY-03, WLD-09, WLD-10): shape, excluded squares,
//! shared squares, specials and the farmers minimum (CTY-06). Built on hand-made states, so each
//! number is worked out here.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_map::{LayerKey, TileRef};
use mysteries_rules_core::catchment::{self, CatchmentRules, Landscape, Reading, SpecialYield};
use mysteries_rules_core::city::{farmers_needed, CityConstants};
use mysteries_rules_core::city_view::city_numbers;
use mysteries_rules_core::economy::mineral_gold;
use mysteries_rules_core::phase::{BuildingBonus, CityContent};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const GEMS: u8 = 1;
const WILD_GAME: u8 = 2;
const CORRUPTED: u32 = 4;
const GUILD: &str = "test:building/miners-guild";

fn values() -> BTreeMap<String, i64> {
    [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

/// Plain squares (code 0) at 1.5 food, gems (code 1) and wild game (code 2).
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        production_pct: Default::default(),
        specials: [
            (
                GEMS,
                SpecialYield {
                    gold: 5,
                    max_size: 0,
                    weapon_grade: 0,
                    outpost_growth: 5,
                    power: 0,
                    unit_cost_pct: 0,
                },
            ),
            (
                WILD_GAME,
                SpecialYield {
                    gold: 0,
                    max_size: 2,
                    weapon_grade: 0,
                    outpost_growth: 0,
                    power: 0,
                    unit_cost_pct: 0,
                },
            ),
        ]
        .into_iter()
        .collect(),
        ..Default::default()
    }
}

/// The panel's content: the city and economy constants, and a Miners' Guild (+50% specials).
fn panel_content() -> CityContent {
    let mut v = values();
    for (key, value) in [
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
    ] {
        v.insert(key.into(), value);
    }
    let guild = BuildingBonus {
        id: GUILD.into(),
        content: mysteries_rules_core::city::content_source(0),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        trade_goods: false,
        special_pct: 50,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    CityContent::new(&v, vec![guild], landscape()).unwrap()
}

/// A state with one city of population 4 and 2 farmers at each position, all owned by wizard 1.
fn game(at: &[(u16, u16)]) -> (GameState, Vec<CityId>) {
    game_with(at, &[])
}

/// Like `game`, with the buildings given to every city.
fn game_with(at: &[(u16, u16)], buildings: &[&str]) -> (GameState, Vec<CityId>) {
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
    let ids = at
        .iter()
        .map(|&(x, y)| {
            let (id, _) = transact(&mut s, |tx| {
                let mut c = Components::new();
                c.insert(POPULATION.into(), Value::Int(4));
                c.insert(FARMERS.into(), Value::Int(2));
                let list = buildings.iter().map(|b| Value::Text((*b).into())).collect();
                c.insert(BUILDINGS.into(), Value::List(list));
                c.insert(STOCK.into(), Value::Int(0));
                c.insert(OWNER.into(), Value::Int(1));
                Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
            })
            .unwrap();
            CityId(id)
        })
        .collect();
    (s, ids)
}

fn index(s: &GameState, x: u16, y: u16) -> u32 {
    s.map.index(TileRef { plane: 0, x, y }).unwrap()
}

fn read(s: &GameState, city: CityId) -> Reading {
    let rules = CatchmentRules::from_values(&values()).unwrap();
    catchment::read(s, city, &rules, &landscape()).expect("the city is there")
}

#[test]
fn the_default_shape_is_five_by_five_minus_corners_and_half_its_food_is_fifteen() {
    let rules = CatchmentRules::from_values(&values()).unwrap();
    assert_eq!(rules.offsets().len(), 21, "5 × 5 minus four corners");
    assert!(!rules.offsets().contains(&(2, 2)), "a corner is left out");
    assert!(rules.offsets().contains(&(2, 1)), "an edge square is in");
    // 21 plain squares at 1.5 food: 31.5 food, half of it 15.75, in whole food 15.
    let (s, ids) = game(&[(10, 10)]);
    assert_eq!(read(&s, ids[0]).half_food, 15);
}

#[test]
fn a_corrupted_square_is_left_out_of_the_food() {
    // Two corrupted squares leave 19 plain squares: 28.5 food, half of it 14.25, so 14.
    let (mut s, ids) = game(&[(10, 10)]);
    for (x, y) in [(10, 9), (11, 11)] {
        let i = index(&s, x, y);
        s.map.write(LayerKey::Flags, i, CORRUPTED).unwrap();
    }
    assert_eq!(read(&s, ids[0]).half_food, 14);
}

#[test]
fn a_special_in_the_catchment_gives_its_gold_and_a_square_outside_gives_nothing() {
    let (mut s, ids) = game(&[(10, 10)]);
    let gems = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, gems, u32::from(GEMS))
        .unwrap();
    let outside = index(&s, 20, 20);
    s.map
        .write(LayerKey::Special, outside, u32::from(GEMS))
        .unwrap();
    let r = read(&s, ids[0]);
    assert_eq!(
        r.minerals.len(),
        1,
        "only the square in the catchment counts"
    );
    assert_eq!(r.minerals[0].gold, 5);
    assert!(!r.minerals[0].shared);
    assert_eq!(mineral_gold(&r.minerals, 0), 5);
    assert_eq!(
        mineral_gold(&r.minerals, 50),
        7,
        "a Miners' Guild: 50% more, rounded down"
    );
}

#[test]
fn each_square_carries_its_mineral_outpost_growth_in_shape_order() {
    // CTY-02: a mineral square adds its outpost growth (5 here); the other squares add 0.
    let (mut s, ids) = game(&[(10, 10)]);
    let gems = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, gems, u32::from(GEMS))
        .unwrap();
    let r = read(&s, ids[0]);
    assert_eq!(r.mineral_squares.iter().sum::<i64>(), 5);
    assert_eq!(r.mineral_squares.iter().filter(|g| **g == 5).count(), 1);
    assert!(
        r.mineral_squares.len() > 1,
        "one entry per catchment square"
    );
}

#[test]
fn a_corrupted_special_gives_nothing() {
    let (mut s, ids) = game(&[(10, 10)]);
    let gems = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, gems, u32::from(GEMS))
        .unwrap();
    s.map.write(LayerKey::Flags, gems, CORRUPTED).unwrap();
    assert!(read(&s, ids[0]).minerals.is_empty());
}

#[test]
fn a_square_held_by_two_cities_counts_in_full_for_food_and_half_for_specials() {
    // Cities one square apart share most of their catchments; gems on a shared square give half.
    let (mut s, ids) = game(&[(10, 10), (11, 10)]);
    let shared = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, shared, u32::from(GEMS))
        .unwrap();
    let r = read(&s, ids[0]);
    assert_eq!(r.minerals.len(), 1);
    assert!(r.minerals[0].shared);
    assert_eq!(mineral_gold(&r.minerals, 0), 2, "5 halved, rounded down");
    assert_eq!(mineral_gold(&r.minerals, 50), 3, "7 halved, rounded down");
    assert_eq!(r.half_food, 15, "food is counted in full while shared");
}

#[test]
fn wild_game_raises_the_maximum_size_and_halves_when_shared() {
    let (mut s, ids) = game(&[(10, 10)]);
    let game_square = index(&s, 9, 10);
    s.map
        .write(LayerKey::Special, game_square, u32::from(WILD_GAME))
        .unwrap();
    assert_eq!(read(&s, ids[0]).special_size, 2);

    let (mut s, ids) = game(&[(10, 10), (11, 10)]);
    let game_square = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, game_square, u32::from(WILD_GAME))
        .unwrap();
    assert_eq!(read(&s, ids[0]).special_size, 1, "+1 when shared");
}

#[test]
fn the_shape_and_flags_come_from_the_constants() {
    let mut v = values();
    v.insert("catchmentCornersCut".into(), 0);
    let rules = CatchmentRules::from_values(&v).unwrap();
    assert_eq!(rules.offsets().len(), 25, "no corners cut: 5 × 5");
    v.insert("catchmentRadius".into(), 9);
    assert!(
        CatchmentRules::from_values(&v).is_err(),
        "a radius above 8 is refused"
    );
    let mut v = values();
    v.remove("catchmentExcludedFlags");
    assert!(
        CatchmentRules::from_values(&v).is_err(),
        "a missing key is refused by name"
    );
}

#[test]
fn the_farmers_minimum_feeds_citizens_and_units_and_is_capped_at_the_population() {
    let c = CityConstants::from_values(&values()).unwrap();
    // Four citizens: two farmers at 2 food each feed them.
    let (s, ids) = game(&[(10, 10)]);
    assert_eq!(farmers_needed(&s, ids[0], &c), 2);
    // Two units on the tile eat 2 more: three farmers.
    let (mut s, ids) = game(&[(10, 10)]);
    let owner = mysteries_core::cities::owner_of(&s, ids[0].0);
    for _ in 0..2 {
        transact(&mut s, |tx| {
            tx.create_unit(mysteries_core::state::Unit {
                x: 10,
                y: 10,
                c: Components::new(),
                owner,
                moves_left: 0,
            });
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    assert_eq!(farmers_needed(&s, ids[0], &c), 3);
    // Eight units would need more farmers than there are citizens: the answer is the population.
    for _ in 0..6 {
        transact(&mut s, |tx| {
            tx.create_unit(mysteries_core::state::Unit {
                x: 10,
                y: 10,
                c: Components::new(),
                owner,
                moves_left: 0,
            });
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    assert_eq!(farmers_needed(&s, ids[0], &c), 4);
}

#[test]
fn the_farmers_minimum_accounts_for_building_food() {
    use mysteries_rules_core::city::farmers_needed_with_bonus;

    let c = CityConstants::from_values(&values()).unwrap();
    // Four citizens (4 food) + two units (2 food) = 6 food needed.
    // With +2 food from a Granary, only 4 food must come from farmers -> 2 farmers.
    let (mut s, ids) = game(&[(10, 10)]);
    let owner = mysteries_core::cities::owner_of(&s, ids[0].0);
    for _ in 0..2 {
        transact(&mut s, |tx| {
            tx.create_unit(mysteries_core::state::Unit {
                x: 10,
                y: 10,
                c: Components::new(),
                owner,
                moves_left: 0,
            });
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    assert_eq!(farmers_needed(&s, ids[0], &c), 3);
    assert_eq!(farmers_needed_with_bonus(&s, ids[0], &c, 2), 2);
    // With +5 food (Granary + Farmers' Market), only 1 food needed -> 1 farmer.
    assert_eq!(farmers_needed_with_bonus(&s, ids[0], &c, 5), 1);
    // With +7 food (Granary + Farmers' Market + Forester's Guild), 0 farmers needed.
    assert_eq!(farmers_needed_with_bonus(&s, ids[0], &c, 7), 0);
}

#[test]
fn gems_add_their_gold_to_the_panel_and_a_miners_guild_scales_them() {
    // Four citizens pay 4 gold at the default rate. Gems in the catchment add 5; a Miners' Guild
    // makes them 7 (50% more, rounded down).
    let c = panel_content();
    let (mut s, ids) = game(&[(10, 10)]);
    let base = city_numbers(&s, ids[0], &c).expect("the city").gold;
    let gems = index(&s, 10, 11);
    s.map
        .write(LayerKey::Special, gems, u32::from(GEMS))
        .unwrap();
    let with_gems = city_numbers(&s, ids[0], &c).expect("the city").gold;
    assert_eq!(with_gems - base, 5);

    let (mut s, ids) = game_with(&[(10, 10)], &[GUILD]);
    s.map
        .write(LayerKey::Special, gems, u32::from(GEMS))
        .unwrap();
    let guild = city_numbers(&s, ids[0], &c).expect("the city").gold;
    assert_eq!(guild - base, 7);
}

#[test]
fn fischerei_adds_half_food_per_water_tile_to_max_size() {
    const WATER: u8 = 1;
    const FISCHEREI: &str = "core-rebalance:building/fischerei";
    let mut c = panel_content();
    c.land.food_tenths.insert(WATER, 5);
    c.buildings.insert(
        FISCHEREI.into(),
        BuildingBonus {
            id: FISCHEREI.into(),
            content: mysteries_rules_core::city::content_source(99),
            production_pct: 0,
            gold_pct: 0,
            growth: 0,
            food: 0,
            max_size: 0,
            housing: false,
            rebel_relief: 0,
            special_pct: 0,
            trade_goods: false,
            power: 0,
            research: 0,
            weapon_grade: 0,
            farmer_food: 0,
            terrain_food_tenths: [(WATER, 5)].into_iter().collect(),
        },
    );

    let (mut s, ids) = game(&[(10, 10)]);
    let water_tiles = [
        index(&s, 9, 10),
        index(&s, 11, 10),
        index(&s, 10, 9),
        index(&s, 10, 11),
    ];
    for idx in water_tiles {
        s.map
            .write(LayerKey::Terrain, idx, u32::from(WATER))
            .unwrap();
    }
    let without = city_numbers(&s, ids[0], &c).expect("city").max_pop;

    let (mut s2, ids2) = game_with(&[(10, 10)], &[FISCHEREI]);
    for idx in water_tiles {
        s2.map
            .write(LayerKey::Terrain, idx, u32::from(WATER))
            .unwrap();
    }
    let with_fischerei = city_numbers(&s2, ids2[0], &c).expect("city").max_pop;
    // 4 water tiles * +0.5 food = +2.0 food = +1 max_size.
    assert_eq!(with_fischerei - without, 1);
}
