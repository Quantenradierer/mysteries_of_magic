//! Helpers shared by the mysteries-scenarios integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers (game setups, unit spawns, trade's lenient `int`) stay in their own file.

use mysteries_core::EventKind;
use mysteries_rules_core::setup::BUILDINGS;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

/// A value of a city's component map.
pub fn city_value(s: &Scenario, city: u32, key: &str) -> Option<Value> {
    s.state()
        .cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(key).cloned())
}

/// An integer city value; panics when it is missing or not an integer.
pub fn int(s: &Scenario, city: u32, key: &str) -> i64 {
    match city_value(s, city, key) {
        Some(Value::Int(n)) => n,
        other => panic!("city {city}: {key} is {other:?}, expected an integer"),
    }
}

/// The building IDs a city holds (empty when it has none).
pub fn buildings(s: &Scenario, city: u32) -> Vec<String> {
    match city_value(s, city, BUILDINGS) {
        Some(Value::List(items)) => items
            .into_iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

/// Seat 0 is ready; the end of turn runs and its events are returned.
pub fn end_turn(s: &mut Scenario) -> Vec<EventKind> {
    s.ready(0);
    s.end_turn_events()
}
