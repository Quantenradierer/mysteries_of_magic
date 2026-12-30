//! The unit table's limit (SYS-06; design). A full unit build drops its
//! production; a build the table refuses is lost and keeps the build; at count + 1 >= 1,000 the
//! city switches to Trade Goods. The test content's limits are 1,000 units, 980 for a human
//! wizard and 950 for AI and neutral units. Built from test content through the real session
//! host, like the city tests.

use mysteries_core::debug::DebugOp;
use mysteries_core::state::BUILD;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::TileRef;
use mysteries_rules_core::setup::STOCK;
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

use crate::common::end_turn;

const SEED: u64 = 11;
const SPEARMAN: &str = "test:unit/spearman";
const TRADE_GOODS: &str = "test:building/trade-goods";

/// A one-seat debug game: the capital's id, with its catchment made plain.
fn one_seat(s: &mut Scenario) -> u32 {
    s.with_test_content().new_debug_game(SEED, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    s.plain_catchment(0, city);
    // Spearmen are the capital's race's units.
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: "test:race/plainsfolk".into(),
        },
    );
    city
}

/// A land tile far from the capital, so the units do not feed or starve it.
fn far_tile(state: &GameState, city: u32) -> (u16, u16) {
    let row = state.cities.get(&CityId(city)).expect("capital exists");
    for y in 0..40u16 {
        for x in 0..60u16 {
            let dx = i32::from(x) - i32::from(row.x);
            let dy = i32::from(y) - i32::from(row.y);
            let far = dx.abs() > 6 || dy.abs() > 6;
            if far && state.map.index(TileRef { plane: 0, x, y }).is_ok() {
                return (x, y);
            }
        }
    }
    panic!("the test map has a tile far from the capital");
}

/// Fills the unit table to `held` units, all on one far tile.
fn fill_table(s: &mut Scenario, city: u32, held: usize) {
    let (x, y) = far_tile(s.state(), city);
    let existing = s.state().units.len();
    for _ in existing..held {
        s.add_unit(0, x, y);
    }
    assert_eq!(s.state().units.len(), held, "the table holds {held} units");
}

/// The city's build item, if it has one.
fn build_of(s: &Scenario, city: u32) -> Option<String> {
    let row = s.state().cities.get(&CityId(city)).expect("capital exists");
    match row.c.get(BUILD) {
        Some(Value::Text(item)) => Some(item.clone()),
        _ => None,
    }
}

/// The city's accumulated production.
fn stock_of(s: &Scenario, city: u32) -> i64 {
    let row = s.state().cities.get(&CityId(city)).expect("capital exists");
    match row.c.get(STOCK) {
        Some(Value::Int(v)) => *v,
        _ => 0,
    }
}

fn completes_a_unit(events: &[EventKind], city: u32) -> bool {
    events.iter().any(|k| {
        matches!(
            k,
            EventKind::BuildCompleted { city: c, item } if *c == city && item == SPEARMAN
        )
    })
}

/// A capital with enough stock to finish a spearman this turn, building one.
fn set_spearman_build(s: &mut Scenario, city: u32) {
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SPEARMAN.into(),
        },
    );
    s.set_city_int(0, city, STOCK, 1000);
}

#[test]
fn a_unit_still_completes_with_the_table_at_the_human_threshold() {
    let mut s = Scenario::new("T-073");
    let city = one_seat(&mut s);
    fill_table(&mut s, city, 980);
    set_spearman_build(&mut s, city);
    let events = end_turn(&mut s);
    assert!(
        completes_a_unit(&events, city),
        "980 held is not above the human threshold, so the spearman is built"
    );
    assert_eq!(s.state().units.len(), 981);
}

#[test]
fn a_unit_build_refused_above_the_human_threshold_is_dropped_and_keeps_the_build() {
    let mut s = Scenario::new("T-073");
    let city = one_seat(&mut s);
    fill_table(&mut s, city, 981);
    set_spearman_build(&mut s, city);
    let events = end_turn(&mut s);
    assert!(
        !completes_a_unit(&events, city),
        "981 held is above 980, so the table refuses the spearman"
    );
    assert_eq!(s.state().units.len(), 981, "no unit was created");
    assert_eq!(stock_of(&s, city), 0, "the production is dropped, not held");
    assert_eq!(
        build_of(&s, city).as_deref(),
        Some(SPEARMAN),
        "the build stays"
    );
}

#[test]
fn a_unit_build_switches_to_trade_goods_when_one_more_would_reach_the_limit() {
    let mut s = Scenario::new("T-073");
    let city = one_seat(&mut s);
    fill_table(&mut s, city, 999);
    set_spearman_build(&mut s, city);
    let events = end_turn(&mut s);
    assert!(!completes_a_unit(&events, city));
    assert_eq!(s.state().units.len(), 999);
    assert_eq!(build_of(&s, city).as_deref(), Some(TRADE_GOODS));
    assert_eq!(stock_of(&s, city), 0);
}

#[test]
fn a_unit_build_switches_to_trade_goods_at_the_table_limit() {
    let mut s = Scenario::new("T-073");
    let city = one_seat(&mut s);
    fill_table(&mut s, city, 1000);
    set_spearman_build(&mut s, city);
    let events = end_turn(&mut s);
    assert!(!completes_a_unit(&events, city));
    assert_eq!(s.state().units.len(), 1000);
    assert_eq!(build_of(&s, city).as_deref(), Some(TRADE_GOODS));
}
