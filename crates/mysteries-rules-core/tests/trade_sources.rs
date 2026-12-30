//! T-142a: the trade sources of a city (ECO-01, design, design): shore, rivers, river mouths,
//! road connections, the Steppefolk' trade gold, the three-times-population cap, and the gold they add.
//! Each number is worked out by hand on a small map built here.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_map::{flag, LayerKey, TileRef};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::city_view::city_numbers;
use mysteries_rules_core::economy::capped_trade;
use mysteries_rules_core::phase::{CityContent, RaceTrait};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_rules_core::trade::{road_connected, road_trade, square_trade, trade_sources};
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const GRASS: u8 = 0;
const OCEAN: u8 = 5;
const STEPPEFOLK: &str = "test:race/steppefolk";
const HILLFOLK: &str = "test:race/hillfolk";
const PLAINSFOLK: &str = "test:race/plainsfolk";

fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(GRASS, 15i64)].into_iter().collect(),
        sailable: [OCEAN].into_iter().collect(),
        ..Default::default()
    }
}

fn content(races: &[(&str, RaceTrait)]) -> CityContent {
    content_with(races, &[])
}

/// The test content with `extra` `ruleConstants` keys set on top of the defaults.
fn content_with(races: &[(&str, RaceTrait)], extra: &[(&str, i64)]) -> CityContent {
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
    values.extend(extra.iter().map(|&(k, v)| (k.to_string(), v)));
    let races = races
        .iter()
        .map(|(id, t)| ((*id).to_string(), *t))
        .collect();
    CityContent::new(&values, Vec::new(), landscape())
        .unwrap()
        .with_races(races)
}

/// A city to place: its square, population, and race (`None` for no race).
struct Spec {
    x: u16,
    y: u16,
    population: i64,
    race: Option<&'static str>,
}

fn city(x: u16, y: u16, population: i64, race: Option<&'static str>) -> Spec {
    Spec {
        x,
        y,
        population,
        race,
    }
}

/// A state of grassland with the cities placed, owned by wizard 1, and no buildings.
fn game(specs: &[Spec]) -> (GameState, Vec<CityId>) {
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
    let ids = specs
        .iter()
        .map(|spec| {
            let (id, _) = transact(&mut s, |tx| {
                let mut c = Components::new();
                c.insert(POPULATION.into(), Value::Int(spec.population));
                c.insert(FARMERS.into(), Value::Int(2));
                c.insert(BUILDINGS.into(), Value::List(Vec::new()));
                c.insert(STOCK.into(), Value::Int(0));
                c.insert(OWNER.into(), Value::Int(1));
                if let Some(race) = spec.race {
                    c.insert(
                        mysteries_rules_core::world_mapgen::RACE_KEY.into(),
                        Value::Text(race.into()),
                    );
                }
                Ok::<u32, Reject>(tx.create_city(City {
                    x: spec.x,
                    y: spec.y,
                    c,
                }))
            })
            .unwrap();
            CityId(id)
        })
        .collect();
    (s, ids)
}

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

fn set(s: &mut GameState, x: u16, y: u16, layer: LayerKey, value: u32) {
    let index = s.map.index(tile(x, y)).unwrap();
    s.map.write(layer, index, value).unwrap();
}

fn row(s: &GameState, id: CityId) -> City {
    s.cities.get(&id).unwrap().clone()
}

/// The trade terms of the city, summed as the trade cap reads them.
fn trade_total(s: &GameState, id: CityId, c: &CityContent) -> i64 {
    trade_sources(s, &row(s, id), c)
        .iter()
        .map(|b| b.value)
        .sum()
}

#[test]
fn a_square_next_to_the_sea_is_shore_and_gives_ten_percent() {
    let (mut s, ids) = game(&[city(10, 10, 4, None)]);
    let c = content(&[]);
    set(&mut s, 11, 10, LayerKey::Terrain, u32::from(OCEAN));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 10);
    assert_eq!(trade_total(&s, ids[0], &c), 10);
}

#[test]
fn a_river_on_the_city_square_gives_twenty_percent() {
    let (mut s, ids) = game(&[city(10, 10, 4, None)]);
    let c = content(&[]);
    set(&mut s, 10, 10, LayerKey::Flags, u32::from(flag::RIVER));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 20);
    assert_eq!(trade_total(&s, ids[0], &c), 20);
}

#[test]
fn a_river_square_next_to_the_sea_is_a_river_mouth_and_gives_thirty_percent() {
    let (mut s, _) = game(&[city(10, 10, 4, None)]);
    let c = content(&[]);
    set(&mut s, 10, 10, LayerKey::Flags, u32::from(flag::RIVER));
    set(&mut s, 9, 10, LayerKey::Terrain, u32::from(OCEAN));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 30);
}

#[test]
fn the_trade_keys_of_the_content_change_the_trade() {
    // Test content has no trade-cap record, so the defaults apply; altered keys must change the
    // square trade and the cap (ECO-01, T-177).
    let (mut s, ids) = game(&[city(10, 10, 4, None)]);
    let c = content_with(
        &[],
        &[
            ("shoreTradePct", 15),
            ("riverTradePct", 25),
            ("riverMouthTradePct", 40),
            ("tradeCapPerCitizenPct", 5),
        ],
    );
    set(&mut s, 11, 10, LayerKey::Terrain, u32::from(OCEAN));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 15);
    set(&mut s, 10, 10, LayerKey::Flags, u32::from(flag::RIVER));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 40);
    set(&mut s, 11, 10, LayerKey::Terrain, u32::from(GRASS));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 25);
    assert_eq!(trade_total(&s, ids[0], &c), 25);
    let sources = trade_sources(&s, &row(&s, ids[0]), &c);
    assert_eq!(
        capped_trade(4, c.trade.cap_per_citizen_pct, &sources)
            .unwrap()
            .value,
        20
    );
}

#[test]
fn the_default_trade_keys_are_the_core_numbers() {
    let c = content(&[]);
    assert_eq!(
        c.trade,
        mysteries_rules_core::trade::TradeConstants {
            shore_pct: 10,
            river_pct: 20,
            river_mouth_pct: 30,
            cap_per_citizen_pct: 3,
        }
    );
}

#[test]
fn a_road_square_is_not_a_river() {
    // The road and river flags once shared bit 1: a road must not give river trade.
    let (mut s, _) = game(&[city(10, 10, 4, None)]);
    let c = content(&[]);
    set(&mut s, 10, 10, LayerKey::Flags, u32::from(flag::ROAD));
    assert_eq!(square_trade(&s, tile(10, 10), &c), 0);
}

#[test]
fn a_plain_inland_square_gives_no_trade() {
    let (s, ids) = game(&[city(10, 10, 4, None)]);
    let c = content(&[]);
    assert_eq!(square_trade(&s, tile(10, 10), &c), 0);
    assert!(trade_sources(&s, &row(&s, ids[0]), &c).is_empty());
}

/// Road squares from (11, 10) to (15, 10): the two cities at (10, 10) and (16, 10) are linked.
fn road_between(s: &mut GameState, from: u16, to: u16) {
    for x in from..=to {
        set(s, x, 10, LayerKey::Flags, u32::from(flag::ROAD));
    }
}

#[test]
fn a_road_to_a_city_of_another_race_adds_its_whole_population() {
    let (mut s, ids) = game(&[
        city(10, 10, 4, Some(PLAINSFOLK)),
        city(16, 10, 10, Some(HILLFOLK)),
    ]);
    let c = content(&[]);
    road_between(&mut s, 11, 15);
    assert_eq!(road_connected(&s, tile(10, 10)), vec![ids[1]]);
    assert_eq!(road_trade(&s, &row(&s, ids[0])), 10);
    assert_eq!(trade_total(&s, ids[0], &c), 10);
}

#[test]
fn a_road_to_a_city_of_the_same_race_adds_half_its_population() {
    let (mut s, ids) = game(&[
        city(10, 10, 4, Some(PLAINSFOLK)),
        city(16, 10, 10, Some(PLAINSFOLK)),
    ]);
    road_between(&mut s, 11, 15);
    assert_eq!(
        road_trade(&s, &row(&s, ids[0])),
        5,
        "10 / 2 for the same race"
    );
}

#[test]
fn the_road_trade_is_capped_at_three_times_the_city_population() {
    // Population 4 caps the road at 12; the other city's 20 would give 20.
    let (mut s, ids) = game(&[
        city(10, 10, 4, Some(PLAINSFOLK)),
        city(16, 10, 20, Some(HILLFOLK)),
    ]);
    road_between(&mut s, 11, 15);
    assert_eq!(road_trade(&s, &row(&s, ids[0])), 12);
}

#[test]
fn a_gap_in_the_road_leaves_the_cities_unconnected() {
    let (mut s, ids) = game(&[
        city(10, 10, 4, Some(PLAINSFOLK)),
        city(16, 10, 10, Some(HILLFOLK)),
    ]);
    road_between(&mut s, 11, 12);
    road_between(&mut s, 14, 15);
    assert!(road_connected(&s, tile(10, 10)).is_empty());
    assert_eq!(road_trade(&s, &row(&s, ids[0])), 0);
}

#[test]
fn a_steppefolk_city_adds_fifty_percent_and_the_cap_still_applies() {
    let steppefolk = RaceTrait {
        trade_gold: 50,
        ..Default::default()
    };
    let (s, ids) = game(&[city(10, 10, 4, Some(STEPPEFOLK))]);
    let c = content(&[(STEPPEFOLK, steppefolk)]);
    assert_eq!(trade_total(&s, ids[0], &c), 50);
    // Population 4 caps the trade at 12 before the buildings join.
    let sources = trade_sources(&s, &row(&s, ids[0]), &c);
    assert_eq!(capped_trade(4, 3, &sources).unwrap().value, 12);
}

#[test]
fn the_sources_add_up_before_the_three_times_population_cap() {
    // Shore 10 + road 10 + Steppefolk 50 = 70, capped at 3 × 10 = 30.
    let steppefolk = RaceTrait {
        trade_gold: 50,
        ..Default::default()
    };
    let (mut s, ids) = game(&[
        city(10, 10, 10, Some(STEPPEFOLK)),
        city(16, 10, 10, Some(HILLFOLK)),
    ]);
    let c = content(&[(STEPPEFOLK, steppefolk)]);
    set(&mut s, 11, 9, LayerKey::Terrain, u32::from(OCEAN));
    road_between(&mut s, 11, 15);
    let sources = trade_sources(&s, &row(&s, ids[0]), &c);
    let values: Vec<i64> = sources.iter().map(|b| b.value).collect();
    assert_eq!(values, vec![10, 10, 50]);
    assert_eq!(capped_trade(10, 3, &sources).unwrap().value, 30);
}

#[test]
fn the_trade_percent_adds_to_the_city_gold() {
    // At population 10 the unrest leaves 8 citizens paying (2 rebels), so the tax is 8 gold. The
    // Steppefolk' 50% is capped at three times the population, 30%: 8 × 1.3 = 10.4, so 10 gold.
    let steppefolk = RaceTrait {
        trade_gold: 50,
        ..Default::default()
    };
    let c = content(&[(STEPPEFOLK, steppefolk)]);
    let (plain, ids) = game(&[city(10, 10, 10, None)]);
    assert_eq!(city_numbers(&plain, ids[0], &c).unwrap().gold, 8);
    let (steppefolk, ids) = game(&[city(10, 10, 10, Some(STEPPEFOLK))]);
    assert_eq!(city_numbers(&steppefolk, ids[0], &c).unwrap().gold, 10);
}
