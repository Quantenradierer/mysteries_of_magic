//! design mechanics on neutral test content: a unit of a standard race is in every race's
//! roster, and a unit's `requires` buildings gate it (UNT-01, CTY-17). Built through the real
//! session host, as `cities.rs` is.

use mysteries_core::debug::DebugOp;
use mysteries_core::Command;
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_scenarios::Scenario;

use crate::common::{buildings, end_turn};

const SEED: u64 = 13;
const PLAINS: &str = "test:race/plainsfolk";
const HILLS: &str = "test:race/hillfolk";
const SPEARMAN: &str = "test:unit/spearman";
const MILITIA: &str = "test:unit/militia";
const PIKEMAN: &str = "test:unit/pikeman";
const SAWMILL: &str = "test:building/sawmill";

/// A debug game with one capital; returns the capital.
fn capital(s: &mut Scenario) -> u32 {
    s.with_test_content().new_debug_game(SEED, 1);
    s.state().cities.iter().next().map(|(id, _)| id.0).unwrap()
}

/// Gives the city a race, then returns its build list.
fn list_for_race(s: &mut Scenario, city: u32, race: &str) -> Vec<String> {
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: race.into(),
        },
    );
    mysteries_core::cities::build_list(s.state(), city)
}

#[test]
fn a_standard_unit_is_in_the_roster_of_every_race() {
    let mut s = Scenario::new("T-180");
    let city = capital(&mut s);
    assert!(list_for_race(&mut s, city, PLAINS).contains(&MILITIA.to_string()));
    assert!(list_for_race(&mut s, city, HILLS).contains(&MILITIA.to_string()));
}

#[test]
fn a_non_standard_unit_stays_in_its_own_races_roster() {
    let mut s = Scenario::new("T-180");
    let city = capital(&mut s);
    let plains = list_for_race(&mut s, city, PLAINS);
    let hills = list_for_race(&mut s, city, HILLS);
    assert!(plains.contains(&SPEARMAN.to_string()));
    assert!(!hills.contains(&SPEARMAN.to_string()));
    assert!(
        !hills.contains(&PIKEMAN.to_string()),
        "the pikeman is plainsfolk's"
    );
}

#[test]
fn a_unit_with_a_missing_required_building_is_refused_until_it_is_built() {
    let mut s = Scenario::new("T-180");
    let city = capital(&mut s);
    let plains = list_for_race(&mut s, city, PLAINS);
    assert!(!buildings(&s, city).contains(&SAWMILL.to_string()));
    assert!(!plains.contains(&PIKEMAN.to_string()), "no barracks yet");
    s.expect_refused(
        0,
        Command::CitySetBuild {
            city,
            item: PIKEMAN.into(),
        },
    );

    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SAWMILL.into(),
        },
    );
    for _ in 0..10 {
        if buildings(&s, city).contains(&SAWMILL.to_string()) {
            break;
        }
        end_turn(&mut s);
    }
    assert!(buildings(&s, city).contains(&SAWMILL.to_string()));
    assert!(mysteries_core::cities::build_list(s.state(), city).contains(&PIKEMAN.to_string()));
}
