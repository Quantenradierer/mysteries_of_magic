//! a starving city must starve. After growth to pop 5 with farmers 2 the net food is -1;
//! the growth stock must accumulate the deficit (`-net * starvationScale` per turn) and the city
//! must shrink within `growthThreshold / (net * scale)` turns, with a `CityShrank` event.

use mysteries_core::{Command, GameState};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::phase::CityContent;

/// Every map square is terrain code 0 at 1.5 food, as in `phase_rules.rs`.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}

fn city_values() -> std::collections::BTreeMap<String, i64> {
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

/// The test content's numbers, as in `phase_rules.rs`: `growthThreshold` 100, `starvationScale` 5,
/// `farmerFood` 2, `citizenFood` 1.
fn city_content() -> CityContent {
    CityContent::new(&city_values(), Vec::new(), landscape()).unwrap()
}

fn setup_city(population: i64, farmers: i64) -> GameState {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(population),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(farmers),
    );
    comp.insert(
        mysteries_rules_core::setup::GROWTH_STOCK.into(),
        mysteries_std::value::Value::Int(0),
    );
    mysteries_core::tx::transact(&mut s, |tx| {
        Ok((
            tx.create_city(mysteries_core::state::City {
                x: 2,
                y: 2,
                c: comp,
            }),
            Vec::<()>::new(),
        ))
    })
    .unwrap();
    s
}

fn run_cities(s: &mut GameState) -> mysteries_core::Outcome {
    s.apply(&Command::SysPhase {
        phase: "test:phase/cities".into(),
        rule: mysteries_rules_core::phase::CITIES.into(),
    })
    .unwrap()
}

fn population(s: &GameState) -> i64 {
    let (_, city) = s.cities.iter().next().expect("one city");
    match city.c.get(mysteries_rules_core::setup::POPULATION) {
        Some(mysteries_std::value::Value::Int(n)) => *n,
        other => panic!("population missing or not whole: {other:?}"),
    }
}

/// pop 5 with farmers 2 eats one more food than it grows (2×2 − 5×1 = −1). Over 60 turns
/// the city must shrink — at −1×5 = −5 stock per turn it starves after 20 turns — and emit
/// `CityShrank`. Before the fix it stayed at pop 5 / food −1 forever.
#[test]
fn a_starving_pop_5_city_shrinks_and_announces_it() {
    let mut s = setup_city(5, 2);
    let mut shrunk_turn: Option<usize> = None;
    for turn in 1..=60usize {
        let out = run_cities(&mut s);
        if out
            .events
            .iter()
            .any(|e| matches!(e.kind, mysteries_core::EventKind::CityShrank { .. }))
        {
            shrunk_turn = Some(turn);
            break;
        }
    }
    let turn = shrunk_turn.expect("a starving city (food -1) shrinks within 60 turns");
    assert!(
        turn <= 21,
        "the city starved only at turn {turn}; it must shrink by turn 21 (100 / (1 × 5) + 1)"
    );
    assert_eq!(population(&s), 4, "one citizen left after the shrink");
}

/// The deficit must accumulate every turn: with the stock starting at −95, one −1-food turn (a
/// −5 deficit) crosses the threshold and the city shrinks on the very next cities phase.
#[test]
fn a_near_threshold_starving_city_shrinks_on_the_next_turn() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(5),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(2),
    );
    comp.insert(
        mysteries_rules_core::setup::GROWTH_STOCK.into(),
        mysteries_std::value::Value::Int(-95),
    );
    mysteries_core::tx::transact(&mut s, |tx| {
        Ok((
            tx.create_city(mysteries_core::state::City {
                x: 2,
                y: 2,
                c: comp,
            }),
            Vec::<()>::new(),
        ))
    })
    .unwrap();
    let out = run_cities(&mut s);
    assert!(
        out.events
            .iter()
            .any(|e| matches!(e.kind, mysteries_core::EventKind::CityShrank { .. })),
        "stock -95 with a -5 deficit crosses the 100 threshold and shrinks now"
    );
    assert_eq!(population(&s), 4);
}

/// A-634: in Core content (`growthThreshold` 1000), `starvationScale` must be 50 (10x the
/// x100-scale multiplier 5) so a `-1` food deficit from unit upkeep shrinks a pop-5 city within
/// 20 turns rather than 200 turns.
#[test]
fn core_scale_starving_city_shrinks_within_20_turns() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    let mut values = city_values();
    values.insert("growthThreshold".into(), 1000);
    values.insert("starvationScale".into(), 50);
    mysteries_rules_core::install_city_phases(
        &mut s,
        CityContent::new(&values, Vec::new(), landscape()).unwrap(),
    );
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(5),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(2),
    );
    comp.insert(
        mysteries_rules_core::setup::GROWTH_STOCK.into(),
        mysteries_std::value::Value::Int(0),
    );
    mysteries_core::tx::transact(&mut s, |tx| {
        Ok((
            tx.create_city(mysteries_core::state::City {
                x: 2,
                y: 2,
                c: comp,
            }),
            Vec::<()>::new(),
        ))
    })
    .unwrap();
    let mut shrunk_turn = None;
    for turn in 1..=25usize {
        let out = run_cities(&mut s);
        if out
            .events
            .iter()
            .any(|e| matches!(e.kind, mysteries_core::EventKind::CityShrank { .. }))
        {
            shrunk_turn = Some(turn);
            break;
        }
    }
    assert_eq!(shrunk_turn, Some(20));
    assert_eq!(population(&s), 4);
}
