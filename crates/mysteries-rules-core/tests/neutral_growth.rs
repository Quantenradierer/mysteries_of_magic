//! T-064a1: neutral cities grow at half rate and stop at their cap (WLD-43; design). The city
//! phase runs over owner-less cities; the cap is 2 × (d + 1), never above 8. The game's difficulty
//! option is absent here, so d is 0 and the cap is 2.

use std::collections::BTreeMap;

use mysteries_core::state::{City, Components, GameState, RuleProfile, Wizard, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Tx};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::phase::{CityContent, NeutralGrowth, CITIES};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, FORTRESS, GROWTH_STOCK, POPULATION};
use mysteries_std::ids::SeatId;
use mysteries_std::value::Value;

/// The test constants the city phases need, with the neutral growth constants (test content).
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
        ("neutralGrowthDivisor", 2),
        ("neutralGrowthPerLevel", 2),
        ("neutralGrowthMax", 8),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

/// Every square is terrain 0 at 1.5 food, as the other city-phase tests use.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}

fn content() -> CityContent {
    let values = values();
    let growth = NeutralGrowth::from_values(&values).unwrap();
    CityContent::new(&values, Vec::new(), landscape())
        .unwrap()
        .with_neutral_growth(growth)
}

fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, content());
    transact(&mut s, |tx| Ok(tx.create_wizard(wizard()))).unwrap();
    s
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

/// A city at (x, y) with `pop` citizens; owned by wizard 0 when `owned`, else owner-less.
fn city(tx: &mut Tx, x: u16, y: u16, pop: i64, owned: bool) -> u32 {
    let mut c = Components::new();
    if owned {
        c.insert(OWNER.into(), Value::Int(0));
    }
    c.insert(POPULATION.into(), Value::Int(pop));
    c.insert(FARMERS.into(), Value::Int(pop));
    c.insert(BUILDINGS.into(), Value::List(Vec::new()));
    c.insert(FORTRESS.into(), Value::Bool(false));
    tx.create_city(City { x, y, c })
}

fn run_cities(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: CITIES.into(),
            rule: CITIES.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

fn int(s: &GameState, id: u32, key: &str) -> i64 {
    match s
        .cities
        .get(&mysteries_std::ids::CityId(id))
        .and_then(|c| c.c.get(key))
    {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

#[test]
fn the_cap_is_two_times_difficulty_plus_one_and_never_above_eight() {
    let growth = NeutralGrowth::from_values(&values()).unwrap();
    assert_eq!(growth.cap(0), 2);
    assert_eq!(growth.cap(1), 4);
    assert_eq!(growth.cap(2), 6);
    assert_eq!(growth.cap(3), 8);
    assert_eq!(growth.cap(4), 8, "2 × 5 is 10, held to the maximum of 8");
}

#[test]
fn a_neutral_city_gains_half_the_growth_points_of_an_owned_one() {
    let mut s = game();
    let (neutral, owned) = transact(&mut s, |tx| {
        let n = city(tx, 5, 5, 1, false);
        let o = city(tx, 30, 20, 1, true);
        Ok((n, o))
    })
    .unwrap()
    .0;
    run_cities(&mut s);
    let raw = int(&s, owned, GROWTH_STOCK);
    let half = int(&s, neutral, GROWTH_STOCK);
    assert!(
        raw > 0,
        "an owned city of 1 with food to spare gains growth points"
    );
    assert_eq!(
        half,
        raw / 2,
        "the neutral city grows at half the owned rate"
    );
}

#[test]
fn a_neutral_city_stops_growing_at_its_cap_and_an_owned_one_does_not() {
    let mut s = game();
    let (neutral, owned) = transact(&mut s, |tx| {
        let n = city(tx, 5, 5, 2, false);
        let o = city(tx, 30, 20, 2, true);
        Ok((n, o))
    })
    .unwrap()
    .0;
    for _ in 0..60 {
        run_cities(&mut s);
    }
    assert_eq!(
        int(&s, neutral, POPULATION),
        2,
        "the cap at difficulty 0 is 2"
    );
    assert!(
        int(&s, owned, POPULATION) > 2,
        "an owned city of 2 keeps growing"
    );
}
